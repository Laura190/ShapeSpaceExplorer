function export_golden(analysisFolder, outFile)
%EXPORT_GOLDEN  Write MATLAB reference ("golden") outputs for the web viewer.
%
%   export_golden(ANALYSISFOLDER, OUTFILE) reads a ShapeSpaceExplorer
%   analysis folder (Experiment 1) and writes OUTFILE, a JSON file holding
%   the numbers the web viewer must reproduce:
%
%     1. Five fixed sets of shapes (shapes 1-50, stack 1, 500 random shapes,
%        stacks 1-45, all shapes): the reference shape picked by the
%        Interactive Shape Slicer rule (the medoid in SCORE x, y) and the
%        average shape (shapemean).
%     2. Space Slicer, 5 x 5 on all shapes: slice bounds, the slice of every
%        shape, each slice's average (raw, each display step, and as drawn),
%        the grid-square counts, and each grid square's average.
%     3. Groups siKif1C (stacks 1-45) and siControl (stacks 46-88): counts,
%        reference shape and average shape.
%     4. Centre of mass per frame for three tracks (Cell Track Viewer).
%     5. The BAM FFT fields (sum_curve, fft_conj, fft_flip) for shapes 1-10.
%
%   The folder must contain BigCellDataStruct.mat and CellShapeData_med.mat
%   (the file the Space Slicer loads; it has the FFT fields). If _med is not
%   there, CellShapeData_slim.mat is used and the FFT fields are computed.
%
%   Needs the Statistics and Machine Learning Toolbox (pca) and the Image
%   Processing Toolbox (poly2mask), about 2 GB of free memory, and well under
%   30 minutes. All shape indices in the output are 1-based, as in MATLAB.
%
%   Example:
%       export_golden('C:\data\experiment1', 'golden_exp1.json')
%
%   Instructions for running it: RUN_GUIDE.md, next to this file.
%
%   Author: Claude (Opus 5.5, claude-opus-5-5), working as developer A,
%   2026-12-21. Ticket F5 (issue #7) of WEB_VIEWER_IMPLEMENTATION_PLAN.md.
%   Licence: GPL v2 or later, like the rest of ShapeSpaceExplorer.
%
%   The ShapeSpaceExplorer functions this needs are copied into this file
%   (section "Copied from ShapeSpaceExplorer" at the end), unchanged except
%   where a comment says so, so the script works without the repository on
%   the MATLAB path. Several of them are local or nested functions in the
%   GUI files and cannot be called from outside.

SCRIPT_VERSION = '1.0.0';
tAll = tic;
if nargin ~= 2
    error('export_golden:usage', ...
        'Usage: export_golden(''<analysis folder>'', ''<output file>.json'')');
end
analysisFolder = char(analysisFolder);
outFile = char(outFile);
say('export_golden %s started.', SCRIPT_VERSION);

% ---------------------------------------------------------------------------
% 1. MATLAB version and toolboxes (stops here if a toolbox is missing)
% ---------------------------------------------------------------------------
env = checkEnvironment();
say('MATLAB %s. Required toolboxes found.', env.matlab_release);

% ---------------------------------------------------------------------------
% 2. Input and output files
% ---------------------------------------------------------------------------
if exist(analysisFolder, 'dir') ~= 7
    error('export_golden:noFolder', 'Folder not found: %s', analysisFolder);
end
medFile = fullfile(analysisFolder, 'CellShapeData_med.mat');
slimFile = fullfile(analysisFolder, 'CellShapeData_slim.mat');
bcdsFile = fullfile(analysisFolder, 'BigCellDataStruct.mat');
if exist(medFile, 'file') == 2
    csdFile = medFile;
elseif exist(slimFile, 'file') == 2
    csdFile = slimFile;
else
    error('export_golden:noShapeFile', ['Neither CellShapeData_med.mat nor ' ...
        'CellShapeData_slim.mat is in %s. Is this the Experiment 1 folder?'], ...
        analysisFolder);
end
if exist(bcdsFile, 'file') ~= 2
    error('export_golden:noTrackFile', ...
        'BigCellDataStruct.mat is not in %s. Is this the Experiment 1 folder?', ...
        analysisFolder);
end
[fid, msg] = fopen(outFile, 'w');
if fid < 0
    error('export_golden:cannotWrite', 'Cannot write the output file %s: %s', ...
        outFile, msg);
end
fclose(fid);

inputFiles = {csdFile, bcdsFile};
env.input_files = struct('name', {}, 'bytes', {}, 'md5', {});
for k = 1:numel(inputFiles)
    d = dir(inputFiles{k});
    say('Checksum of %s (%.0f MB) ...', d.name, d.bytes / 1e6);
    env.input_files(k).name = d.name;
    env.input_files(k).bytes = d.bytes;
    env.input_files(k).md5 = fileMd5(inputFiles{k});
end

% ---------------------------------------------------------------------------
% 3. Load the data
% ---------------------------------------------------------------------------
say('Loading %s (this can take several minutes) ...', csdFile);
tLoad = tic;
S = load(csdFile, 'CellShapeData');
if ~isfield(S, 'CellShapeData')
    error('export_golden:badFile', 'No variable CellShapeData in %s.', csdFile);
end
CSD = S.CellShapeData;
clear S
say('Loading %s ...', bcdsFile);
S = load(bcdsFile, 'BigCellDataStruct');
if ~isfield(S, 'BigCellDataStruct')
    error('export_golden:badFile', 'No variable BigCellDataStruct in %s.', bcdsFile);
end
BigCellDataStruct = S.BigCellDataStruct;
clear S
say('Loaded in %.0f s.', toc(tLoad));

N = length(CSD.point);
hasStoredFft = all(isfield(CSD.point, {'sum_curve', 'fft_conj', 'fft_flip'}));
if ~hasStoredFft
    say('The FFT fields are not in this file: computing them ...');
    CSD = addFftFields(CSD);
end

% Each MATLAB tool reads SCORE in its own way; use each tool's way for its case.
scoreExplorer = getScoreFrom(CSD);   % InteractiveShapeSlicer (point SCORE)
scoreSlicer = slicerScore(CSD);      % SpaceSlicer (set.SCORE if present)

[~, csdName, csdExt] = fileparts(csdFile);
data = struct();
data.n_shapes = N;
data.expected_n_shapes = 7845;
data.shape_file = [csdName csdExt];
data.fft_fields = ternary(hasStoredFft, 'stored in the file', ...
    'computed by this script (BAM_DM_frame.m lines 11-15)');
data.coords_comp_size = size(CSD.point(1).coords_comp);
data.score_explorer_size = size(scoreExplorer);
data.score_slicer_size = size(scoreSlicer);
if isequal(size(scoreExplorer), size(scoreSlicer))
    data.score_explorer_vs_slicer_max_abs_diff = max(abs(scoreExplorer(:) - scoreSlicer(:)));
else
    data.score_explorer_vs_slicer_max_abs_diff = NaN;
end
data.n_distinct_score_xy = size(unique(scoreExplorer(:, 1:2), 'rows'), 1);
stackIndices = getStackIndices(BigCellDataStruct);
data.n_track_entries = numel(BigCellDataStruct);
data.n_track_entries_without_contours = sum(arrayfun(@(t) isempty(t.Contours), ...
    BigCellDataStruct));
data.stack_indices_length = numel(stackIndices);
if N ~= data.expected_n_shapes
    say('NOTE: %d shapes, but Experiment 1 has 7845. Is this the right folder?', N);
end
if data.stack_indices_length ~= N
    say('NOTE: the tracks hold %d frames but there are %d shapes.', ...
        data.stack_indices_length, N);
end

% ---------------------------------------------------------------------------
% 4. The five cases. A case that fails is recorded and the others still run.
% ---------------------------------------------------------------------------
out = struct();
out.format = 'sse-golden';
out.format_version = 1;
out.meta = struct();
out.data = data;
out.index_sets = runCase('1 of 5: fixed index sets', ...
    @() caseIndexSets(CSD, scoreExplorer, BigCellDataStruct, N));
out.slicer = runCase('2 of 5: Space Slicer 5 x 5', ...
    @() caseSlicer(CSD, scoreSlicer, 5, 5));
out.groups = runCase('3 of 5: groups', ...
    @() caseGroups(CSD, scoreSlicer, BigCellDataStruct));
out.tracks = runCase('4 of 5: track centres of mass', ...
    @() caseTracks(BigCellDataStruct));
out.fft = runCase('5 of 5: FFT fields', @() caseFft(CSD, hasStoredFft));

% ---------------------------------------------------------------------------
% 5. Write the JSON file
% ---------------------------------------------------------------------------
out.meta.script = 'export_golden.m';
out.meta.script_version = SCRIPT_VERSION;
out.meta.script_author = 'Claude (Opus 5.5, claude-opus-5-5), working as developer A';
out.meta.created = datestr(now, 'yyyy-mm-ddTHH:MM:SS');
out.meta.analysis_folder = analysisFolder;
out.meta.seconds_total = toc(tAll);
out.meta.index_base = 1;
out.meta.environment = env;
out.meta.notes = {
    'All shape indices are 1-based positions in CellShapeData.point (MATLAB order).'
    'Complex arrays are written as {"re": [...], "im": [...]}; numbers use %.17g (full double precision); NaN and Inf are written as null.'
    'A matrix is written as a list of its rows. Vectors are written flat, whatever their orientation in MATLAB; coords_comp_size gives the orientation of the outlines.'
    'mean is the shapemean output (1 x 512). The Space Slicer conjugates it (avshape = shapemean(...)''), so its display steps start from conj(mean).'
    'Index sets are in ascending order, as the Interactive Shape Slicer receives brushed points in plot order.'
    'medoid_distance_sum and medoid_runner_up_gap are computed vectorised, so they can differ from the loop in getCenterCoordinate in the last bits; a gap near 0 means the medoid choice is fragile.'
    'slicer.squares.counts(k, j) is the number of shapes in y slice k and x slice j (calculateAllHistos).'
    };
say('Writing %s ...', outFile);
txt = toJson(out, '');
fid = fopen(outFile, 'w', 'n', 'UTF-8');
if fid < 0
    error('export_golden:cannotWrite', 'Cannot write the output file %s.', outFile);
end
fprintf(fid, '%s\n', txt);
fclose(fid);
d = dir(outFile);
nFailed = sum(cellfun(@(f) strcmp(out.(f).status, 'error'), ...
    {'index_sets', 'slicer', 'groups', 'tracks', 'fft'}));
say('Done in %.1f minutes. Wrote %s (%.1f MB).', toc(tAll) / 60, outFile, d.bytes / 1e6);
if nFailed > 0
    say('%d of the 5 cases FAILED (see the messages above). Please send the file and those messages to A.', nFailed);
else
    say('All 5 cases succeeded. Please send %s to A.', d.name);
end
end


% ===========================================================================
% Cases
% ===========================================================================

function r = caseIndexSets(CSD, SCORE, BigCellDataStruct, N)
% Rule of the Interactive Shape Slicer (InteractiveShapeSlicer.m,
% genFig_ClickedCallback, lines 313-325): the brushed points in plot order,
% their medoid by getCenterCoordinate, the shapes found again by
% findSelectedIdx, then shapemean.
prevRng = rng;
rng(42, 'twister');
perm = randperm(N, 500);
rng(prevRng);
defs = {
    'first_50',            1:50,                                               50
    'stack_1',             find(getIndicesForGroup(BigCellDataStruct, 1)),     68
    'random_500_seed_42',  sort(perm),                                         500
    'siKif1C_stacks_1_45', find(getIndicesForGroup(BigCellDataStruct, 1:45)),  5009
    'all',                 1:N,                                                7845
    };
r = struct();
r.rule = ['Interactive Shape Slicer: reference = medoid of SCORE(:,1:2) over the set ' ...
    '(getCenterCoordinate, first minimum), mean = shapemean(set, reference). ' ...
    'SCORE from CellShapeData.point.SCORE (getScoreFrom).'];
r.random_500 = 'rng(42, ''twister''); randperm(N, 500); then sorted';
sets = struct([]);
for k = 1:size(defs, 1)
    idx = defs{k, 2};
    idx = idx(:)';
    say('  %s: %d shapes', defs{k, 1}, numel(idx));
    s = struct();
    s.name = defs{k, 1};
    s.n = numel(idx);
    s.expected_n = defs{k, 3};
    s.indices = idx;
    if k == 3
        s.randperm_order = perm;
    else
        s.randperm_order = [];
    end
    x = SCORE(idx, 1);
    y = SCORE(idx, 2);
    [cx, cy, ix] = getCenterCoordinate(x, y);
    ref = idx(ix);
    s.reference_index = ref;
    s.reference_position_in_set = ix;
    [s.medoid_distance_sum, s.medoid_runner_up_gap] = medoidMargin(x, y, ix);
    [selectedIdx, mIdx] = explorerLookup(SCORE, x, y, cx, cy);
    s.explorer_reference_index = mIdx;
    s.explorer_lookup_matches = isequal(selectedIdx(:)', idx) && isequal(mIdx, ref);
    s.mean = shapemean(CSD, idx, ref, 0);
    if s.n ~= s.expected_n
        say('  NOTE: %s has %d shapes, expected %d.', s.name, s.n, s.expected_n);
    end
    if isempty(sets)
        sets = s;
    else
        sets(end + 1) = s; %#ok<AGROW>
    end
end
r.sets = sets;
end


function r = caseSlicer(CSD, SCORE, nx, ny)
% Space Slicer (SpaceSlicer.m) with x_slices = nx and y_slices = ny on all
% shapes: slicey_magoo for the x and y slices, calculateAllHistos for the
% grid, writeAvgShape for the grid-square averages.
r = struct();
r.score_source = 'CellShapeData.set.SCORE (SpaceSlicer.m lines 15-22)';
r.x_slices = nx;
r.y_slices = ny;

% Run slicey_magoo exactly as SpaceSlicer does (it draws, so in a hidden
% figure), to check the recorded steps below against it.
fig = figure('Visible', 'off');
try
    [b1, xShapes] = slicey_magoo(CSD, SCORE, [1 0], nx, true, [138 164 208] / 255);
    clf(fig);
    [b2, yShapes] = slicey_magoo(CSD, SCORE, [0 1], ny, true, [167 188 68] / 255);
catch err
    close(fig);
    rethrow(err);
end
close(fig);

say('  x slices');
r.x = sliceDetails(CSD, SCORE, [1 0], nx);
r.x.check_bounds_equal_slicey_magoo = isequal(r.x.bounds, b1);
r.x.check_display_max_abs_diff_vs_slicey_magoo = maxCellDiff({r.x.slices.display}, xShapes);
say('  y slices');
r.y = sliceDetails(CSD, SCORE, [0 1], ny);
r.y.check_bounds_equal_slicey_magoo = isequal(r.y.bounds, b2);
r.y.check_display_max_abs_diff_vs_slicey_magoo = maxCellDiff({r.y.slices.display}, yShapes);

say('  grid squares');
[~, ~, matrix, idxMatrix] = calculateAllHistos(CSD, SCORE, nx, ny);
r.squares = struct();
r.squares.counts = matrix;
r.squares.rule = ['writeAvgShape (SpaceSlicer.m lines 248-297): reference = the shape in ' ...
    'the square with the smallest |SCORE(:,1)| (vect = [0,1]); then conjugate, PCA ' ...
    'rotation, sign flip and 45 degree rotation; no scaling.'];
r.squares.cells = squareAverages(idxMatrix, SCORE, CSD);
end


function r = caseGroups(CSD, SCORE, BigCellDataStruct)
% Group membership as SpaceSlicer.m lines 111-121 (getIndicesForGroup), and
% group averages as plotAverageShapePerGroup (lines 158-180).
defs = {
    'siKif1C',   1:45,   5009
    'siControl', 46:88,  2836
    };
r = struct();
r.rule = ['Members: getIndicesForGroup(BigCellDataStruct, stacks). Reference: medoid ' ...
    'of SCORE(:,1:2) over the members (getCenterCoordinate). Mean: shapemean. ' ...
    'SCORE from CellShapeData.set.SCORE, as in SpaceSlicer.'];
painted = zeros(size(getStackIndices(BigCellDataStruct)));
groups = struct([]);
for k = 1:size(defs, 1)
    gIds = getIndicesForGroup(BigCellDataStruct, defs{k, 2});
    painted = painted + gIds;
    ax = find(gIds == 1);
    s = struct();
    s.name = defs{k, 1};
    s.stacks = defs{k, 2};
    s.n = numel(ax);
    s.expected_n = defs{k, 3};
    x = SCORE(ax, 1);
    y = SCORE(ax, 2);
    [~, ~, ix] = getCenterCoordinate(x, y);
    s.reference_index = ax(ix);
    s.mean = shapemean(CSD, ax, ax(ix), 0);
    if s.n ~= s.expected_n
        say('  NOTE: %s has %d shapes, expected %d.', s.name, s.n, s.expected_n);
    end
    if isempty(groups)
        groups = s;
    else
        groups(end + 1) = s; %#ok<AGROW>
    end
end
r.groups = groups;
r.n_no_group = sum(painted == 0);
r.n_in_more_than_one_group = sum(painted > 1);
end


function r = caseTracks(BigCellDataStruct)
% Cell Track Viewer centre of mass (CellTrackViewer.m, calculateGravityTrackFrom,
% lines 151-170) for the first, a middle and the last track entry that has a
% stack number, a cell number and at least one contour.
s = size(BigCellDataStruct);
nonEmpty = [];
for i = 1:s(2)
    t = BigCellDataStruct(i);
    if ~(isempty(t.Stack_number) || isempty(t.Cell_number)) && ~isempty(t.Contours)
        nonEmpty(end + 1) = i; %#ok<AGROW>
    end
end
r = struct();
r.rule = ['Entries of BigCellDataStruct (1-based) with a stack number, a cell number and ' ...
    'at least one contour; the first, the ceil(n/2)-th and the last of them. Centre of ' ...
    'mass by calculateGravityTrackFrom: poly2mask with the running maximum x and y as ' ...
    'the image size, then the mean pixel position.'];
r.n_entries = s(2);
r.n_entries_used = numel(nonEmpty);
pick = unique([nonEmpty(1), nonEmpty(ceil(numel(nonEmpty) / 2)), nonEmpty(end)], 'stable');
tracks = struct([]);
for k = 1:numel(pick)
    e = pick(k);
    handles = struct();
    handles.track = BigCellDataStruct(e);
    com = calculateGravityTrackFrom(handles);
    t = handles.track;
    nF = length(t.Contours);
    nPoints = zeros(1, nF);
    runXmax = zeros(1, nF);
    runYmax = zeros(1, nF);
    nPixels = zeros(1, nF);
    xmax = 0;
    ymax = 0;
    for i = 1:nF
        curve = t.Contours{i};
        nPoints(i) = size(curve, 1);
        xmax = max(xmax, max(curve(:, 1)));
        ymax = max(ymax, max(curve(:, 2)));
        runXmax(i) = xmax;
        runYmax(i) = ymax;
        bw = poly2mask(curve(:, 1), curve(:, 2), ymax, xmax);
        nPixels(i) = nnz(bw);
    end
    rec = struct();
    rec.entry_index = e;
    rec.stack_number = t.Stack_number;
    rec.cell_number = t.Cell_number(:)';
    rec.n_frames = nF;
    rec.points_per_frame = nPoints;
    rec.running_xmax = runXmax;
    rec.running_ymax = runYmax;
    rec.mask_pixels = nPixels;
    rec.com_x = com(:, 1)';
    rec.com_y = com(:, 2)';
    rec.first_frame_contour = t.Contours{1};
    say('  entry %d: stack %g, %d frames', e, t.Stack_number, nF);
    if isempty(tracks)
        tracks = rec;
    else
        tracks(end + 1) = rec; %#ok<AGROW>
    end
end
r.tracks = tracks;
end


function r = caseFft(CSD, hasStored)
% BAM FFT fields: as stored in the file (if they are) and as computed by the
% formulas in BAM_DM_frame.m lines 11-15, for shapes 1-10, plus the largest
% difference between the two over all shapes.
r = struct();
r.stored_fields_in_file = hasStored;
r.formulas = ['sum_curve = sum(real(c).^2+imag(c).^2); fft_conj = fft(conj(c)); ' ...
    'fft_flip = fft(flipud(c)); c = coords_comp (BAM_DM_frame.m lines 11-15)'];
N = length(CSD.point);
shapes = struct([]);
for i = 1:min(10, N)
    c = CSD.point(i).coords_comp;
    rec = struct();
    rec.index = i;
    rec.coords_comp = c;
    rec.computed_sum_curve = sum(real(c).^2 + imag(c).^2);
    rec.computed_fft_conj = fft(conj(c));
    rec.computed_fft_flip = fft(flipud(c));
    if hasStored
        rec.stored_sum_curve = CSD.point(i).sum_curve;
        rec.stored_fft_conj = CSD.point(i).fft_conj;
        rec.stored_fft_flip = CSD.point(i).fft_flip;
    else
        rec.stored_sum_curve = [];
        rec.stored_fft_conj = [];
        rec.stored_fft_flip = [];
    end
    if isempty(shapes)
        shapes = rec;
    else
        shapes(end + 1) = rec; %#ok<AGROW>
    end
end
r.shapes = shapes;
d = struct('sum_curve', NaN, 'fft_conj', NaN, 'fft_flip', NaN);
if hasStored
    d = struct('sum_curve', 0, 'fft_conj', 0, 'fft_flip', 0);
    for i = 1:N
        c = CSD.point(i).coords_comp;
        p = CSD.point(i);
        d.sum_curve = max(d.sum_curve, abs(p.sum_curve - sum(real(c).^2 + imag(c).^2)));
        d.fft_conj = max(d.fft_conj, max(abs(p.fft_conj(:) - reshape(fft(conj(c)), [], 1))));
        d.fft_flip = max(d.fft_flip, max(abs(p.fft_flip(:) - reshape(fft(flipud(c)), [], 1))));
    end
end
r.max_abs_diff_stored_vs_computed_all_shapes = d;
end


% ===========================================================================
% Helpers written for this script
% ===========================================================================

function S = sliceDetails(CSD, SCORE, vect, num)
% A copy of slicey_magoo (SpaceSlicer.m lines 457-499) with the plotting
% removed and each intermediate result recorded. The computing lines are
% unchanged; two of them are split in two so that the values in between can
% be recorded (marked "split").
d = length(vect);
Score = SCORE(:, 1:d);
vect = vect(:) / norm(vect(:));
proj = Score * vect;
[idx, bounds] = compSliceGrouping(CSD, SCORE, vect, num);

normproj = Score - proj * vect';
normproj_d = sqrt(diag(normproj * normproj'));
if d <= 2
    centres = mean([bounds(1:num); bounds(2:(num + 1))]);
    centres = centres' * vect';
    centres = centres(:, 1) + 1i * centres(:, 2);
    step = bounds(2) - bounds(1);
else
    centres = 1:num;
    step = 1;
end
S = struct();
S.vector = vect(:)';
S.bounds = bounds;
S.bin = idx(:)';
S.bin_counts = arrayfun(@(i) sum(idx == i), 1:num);
S.step = step;
S.centres = centres(:).';
S.rule = ['Reference: the shape in the slice with the smallest distance to the slicing ' ...
    'axis (min abs(normproj_d)). Display: conj(mean), rotate by -atan2(c(2),c(1)) with ' ...
    'c = pca([real imag]), multiply by -sign(max(real)+min(real)), rotate by pi/4, ' ...
    'scale to 0.5*step/(1.1*max(abs)).'];
empty = struct('slice', [], 'n', [], 'reference_index', [], 'mean', [], ...
    'pca_coeff', [], 'pca_theta', [], 'after_rotation', [], 'sign_term', [], ...
    'after_sign', [], 'normalised', [], 'display', []);
slices = repmat(empty, 1, num);
for i = 1:num
    cellset_idx = find(idx == i);
    slices(i).slice = i;
    slices(i).n = numel(cellset_idx);
    if isempty(cellset_idx)
        continue;
    end
    [~, mid] = min(abs(normproj_d(cellset_idx)));
    m = shapemean(CSD, cellset_idx, cellset_idx(mid), 0);   % split
    avshape = m';                                          % split
    slices(i).reference_index = cellset_idx(mid);
    slices(i).mean = m;
    c = pca([real(avshape) imag(avshape)]);
    theta = atan2(c(2), c(1));
    avshape = avshape * exp(1i * (-theta));
    slices(i).pca_coeff = c;
    slices(i).pca_theta = theta;
    slices(i).after_rotation = avshape;
    sgn = sign(max(real(avshape)) + min(real(avshape)));    % split
    avshape = -avshape * sgn;                               % split
    slices(i).sign_term = sgn;
    slices(i).after_sign = avshape;
    avshape = avshape * exp(1i * (pi / 4)); % 45 degree
    slices(i).normalised = avshape;
    avshape = 0.5 * step * avshape / (1.1 * max(abs(avshape)));
    slices(i).display = avshape;
end
S.slices = slices;
end


function cells = squareAverages(idxMatrix, SCORE, CellShapeData)
% writeAvgShape (SpaceSlicer.m lines 248-297) with the plotting and saving
% removed and the results recorded. The computing lines are unchanged except
% the ones marked "split", as in sliceDetails.
s = size(idxMatrix);
vect = [0, 1];
proj = SCORE(:, 1:2) * vect';
normproj = SCORE(:, 1:2) - proj * vect;
normproj_d = sqrt(diag(normproj * normproj'));
empty = struct('y_slice', [], 'x_slice', [], 'n', [], 'reference_index', [], ...
    'mean', [], 'pca_coeff', [], 'pca_theta', [], 'sign_term', [], 'normalised', []);
cells = repmat(empty, 1, s(1) * s(2));
k = 0;
for j = 1:s(1)
    for i = 1:s(2)
        k = k + 1;
        ax = idxMatrix{j, i};
        cells(k).y_slice = j;
        cells(k).x_slice = i;
        cells(k).n = numel(ax);
        if ~isempty(ax)
            [~, mid] = min(abs(normproj_d(ax)));
            m = shapemean(CellShapeData, ax, ax(mid), 0);   % split
            avshape = m';                                  % split
            cells(k).reference_index = ax(mid);
            cells(k).mean = m;
            c = pca([real(avshape) imag(avshape)]);
            theta = atan2(c(2), c(1));
            avshape = avshape * exp(1i * (-theta));
            sgn = sign(max(real(avshape)) + min(real(avshape)));   % split
            avshape = -avshape * sgn;                              % split
            avshape = avshape * exp(1i * (pi / 4)); % 45 degree
            cells(k).pca_coeff = c;
            cells(k).pca_theta = theta;
            cells(k).sign_term = sgn;
            cells(k).normalised = avshape;
        end
    end
end
end


function [selectedIdx, mIdx] = explorerLookup(SCORE, x, y, cx, cy)
% Gives the same result as findSelectedIdx (InteractiveShapeSlicer.m lines
% 345-362), vectorised so it is fast on all 7,845 shapes: for each brushed
% point, the LAST shape whose SCORE(1) and SCORE(2) are exactly equal (the
% original loop keeps overwriting), and mIdx from the FIRST brushed point
% equal to the centre.
selectedIdx = zeros(length(x), 1);
for i = 1:length(x)
    j = find(SCORE(:, 1) == x(i) & SCORE(:, 2) == y(i), 1, 'last');
    if ~isempty(j)
        selectedIdx(i) = j;
    end
end
mIdx = [];
for i = 1:length(x)
    if cx == x(i) && cy == y(i)
        mIdx = selectedIdx(i);
        break;
    end
end
end


function [best, gap] = medoidMargin(x, y, ix)
% Sum of distances from the chosen medoid to all points, and how much larger
% the next-best sum is. Vectorised in blocks, so the sums can differ from
% getCenterCoordinate's loop in the last bits.
n = numel(x);
x = x(:);
y = y(:);
sums = zeros(n, 1);
blk = 1000;
for a = 1:blk:n
    b = min(n, a + blk - 1);
    dx = bsxfun(@minus, x(a:b), x');
    dy = bsxfun(@minus, y(a:b), y');
    sums(a:b) = sum(sqrt(dx .^ 2 + dy .^ 2), 2);
end
best = sums(ix);
others = sums;
others(ix) = [];
if isempty(others)
    gap = NaN;
else
    gap = min(others) - best;
end
end


function d = maxCellDiff(a, b)
% Largest absolute difference between matching arrays in two cell arrays.
if numel(a) ~= numel(b)
    d = Inf;
    return;
end
d = 0;
for i = 1:numel(a)
    if isempty(a{i}) && isempty(b{i})
        continue;
    end
    if numel(a{i}) ~= numel(b{i})
        d = Inf;
        return;
    end
    d = max(d, max(abs(a{i}(:) - b{i}(:))));
end
end


function CSD = addFftFields(CSD)
% The loop of BAM_DM_frame.m lines 11-16, with Frame renamed CSD.
nobs = size(CSD.point, 2);
for i = 1:nobs
    curve = CSD.point(i).coords_comp;
    CSD.point(i).sum_curve = sum(real(curve).^2 + imag(curve).^2);
    CSD.point(i).fft_conj = fft(conj(curve));
    CSD.point(i).fft_flip = fft(flipud(curve));
end
end


function SCORE = slicerScore(CellShapeData)
% How SpaceSlicer.m (lines 15-22) gets SCORE.
N = length(CellShapeData.point);
if isfield(CellShapeData.set, 'SCORE')
    SCORE = CellShapeData.set.SCORE;
else
    for i = 1:N
        SCORE(i, :) = CellShapeData.point(i).SCORE; %#ok<AGROW>
    end
end
end


function env = checkEnvironment()
% Record MATLAB and toolbox versions; stop if a needed toolbox is missing.
env = struct();
env.matlab_version = version;
env.matlab_release = version('-release');
env.computer = computer;
v = ver;
env.products = struct('name', {v.Name}, 'version', {v.Version}, 'release', {v.Release});
needed = {
    'pca',       'Statistics_Toolbox', 'Statistics and Machine Learning Toolbox'
    'poly2mask', 'Image_Toolbox',      'Image Processing Toolbox'
    };
missing = {};
for k = 1:size(needed, 1)
    hasFunction = ~isempty(which(needed{k, 1}));
    hasLicence = license('test', needed{k, 2}) == 1;
    if ~(hasFunction && hasLicence)
        missing{end + 1} = sprintf('the %s (for the function %s)', ...
            needed{k, 3}, needed{k, 1}); %#ok<AGROW>
    end
end
if ~isempty(missing)
    error('export_golden:missingToolbox', ['This script needs %s, which this MATLAB ' ...
        'does not have. Type ver in the Command Window to see what is installed. ' ...
        'Please run the script on a MATLAB that has it, or tell A.'], ...
        strjoin(missing, ' and '));
end
env.pca_file = which('pca');
env.poly2mask_file = which('poly2mask');
env.fft_library = '';
try
    env.fft_library = version('-fftw');
catch
end
end


function r = runCase(label, f)
% Run one case; record its result, or its error so the other cases still run.
say('Case %s ...', label);
t = tic;
r = struct('status', 'ok', 'seconds', 0);
try
    res = f();
    names = fieldnames(res);
    for k = 1:numel(names)
        r.(names{k}) = res.(names{k});
    end
catch err
    r.status = 'error';
    r.error_identifier = err.identifier;
    r.error_message = err.message;
    r.error_stack = arrayfun(@(s) sprintf('%s line %d', s.name, s.line), ...
        err.stack, 'UniformOutput', false);
    say('  FAILED: %s', err.message);
end
r.seconds = toc(t);
say('  finished in %.1f s.', r.seconds);
end


function h = fileMd5(path)
% MD5 of a file, read in 16 MB blocks (uses Java, which MATLAB includes).
h = '';
fid = -1;
try
    md = java.security.MessageDigest.getInstance('MD5');
    fid = fopen(path, 'r');
    if fid < 0
        error('cannot open the file');
    end
    while true
        buf = fread(fid, 16 * 1024 * 1024, '*uint8');
        if isempty(buf)
            break;
        end
        md.update(typecast(buf, 'int8'));
    end
    fclose(fid);
    fid = -1;
    d = typecast(md.digest(), 'uint8');
    h = lower(reshape(dec2hex(d, 2)', 1, []));
catch err
    if fid >= 0
        fclose(fid);
    end
    h = ['not computed: ' err.message];
end
end


function say(varargin)
% Progress message with the time of day.
fprintf('[%s] %s\n', datestr(now, 'HH:MM:SS'), sprintf(varargin{:}));
end


function v = ternary(cond, a, b)
if cond
    v = a;
else
    v = b;
end
end


function s = toJson(v, ind)
% Minimal JSON writer: full double precision (%.17g), complex arrays as
% {"re", "im"}, matrices as lists of rows, NaN and Inf as null.
nl = char(10);
in2 = [ind '  '];
if ischar(v)
    s = ['"' jsonEscape(v) '"'];
elseif isstruct(v)
    if numel(v) ~= 1
        parts = cell(1, numel(v));
        for k = 1:numel(v)
            parts{k} = [in2 toJson(v(k), in2)];
        end
        s = jsonList(parts, ind);
    else
        names = fieldnames(v);
        if isempty(names)
            s = '{}';
            return;
        end
        parts = cell(1, numel(names));
        for k = 1:numel(names)
            parts{k} = [in2 '"' names{k} '": ' toJson(v.(names{k}), in2)];
        end
        s = ['{' nl strjoin(parts, [',' nl]) nl ind '}'];
    end
elseif iscell(v)
    parts = cell(1, numel(v));
    for k = 1:numel(v)
        parts{k} = [in2 toJson(v{k}, in2)];
    end
    s = jsonList(parts, ind);
elseif islogical(v) && isscalar(v)
    s = ternary(v, 'true', 'false');
elseif isnumeric(v) || islogical(v)
    if isnumeric(v) && ~isreal(v)
        s = ['{"re": ' jsonNumbers(real(v)) ', "im": ' jsonNumbers(imag(v)) '}'];
    else
        s = jsonNumbers(v);
    end
else
    s = ['"(' class(v) ' not written)"'];
end
end


function s = jsonList(parts, ind)
if isempty(parts)
    s = '[]';
else
    nl = char(10);
    s = ['[' nl strjoin(parts, [',' nl]) nl ind ']'];
end
end


function s = jsonNumbers(v)
v = double(v);
if isempty(v)
    s = '[]';
elseif isscalar(v)
    s = numberList(v);
elseif isvector(v)
    s = ['[' numberList(v) ']'];
elseif ismatrix(v)
    rows = cell(1, size(v, 1));
    for r = 1:size(v, 1)
        rows{r} = ['[' numberList(v(r, :)) ']'];
    end
    s = ['[' strjoin(rows, ',') ']'];
else
    s = ['[' numberList(v(:)') ']'];
end
end


function s = numberList(v)
s = sprintf('%.17g,', v);
s = s(1:end - 1);
s = regexprep(s, '-?Inf|NaN', 'null');
end


function s = jsonEscape(s)
s = strrep(s, '\', '\\');
s = strrep(s, '"', '\"');
s = strrep(s, char(10), '\n');
s = strrep(s, char(13), '\r');
s = strrep(s, char(9), '\t');
end


% ===========================================================================
% Copied from ShapeSpaceExplorer. The code is unchanged except: a first
% comment line giving the source file and lines; an "end" closing the
% function where the original had none (this file needs one on every
% function); and the progress bar removed where a comment says so.
% ===========================================================================

function [ shape ] = shapemean( CSD, cellset_idx, middle_idx, ploton )
% From 4-Shape_Averaging/shapemean.m lines 1-33.
%SHAPEMEAN Summary of this function goes here
%   Detailed explanation goes here
if isempty(cellset_idx)
    shape=[];
    return
end

N=length(CSD.point);
n=length(cellset_idx);

newcellarray=zeros(n,512);
sc=CSD.point(middle_idx).sum_curve;
ff=CSD.point(middle_idx).fft_flip;
for i=1:n
    idx=cellset_idx(i);
    [~,R,phi]=BAM(CSD.point(idx).sum_curve,sc,CSD.point(idx).fft_conj,ff);
    complex_A=CSD.point(idx).coords_comp;
    rotated_A=exp(1i*phi)*complex_A;
    rotated_and_cycled_A=rotated_A([(1+R):end 1:R]);
    newcellarray(i,:)=rotated_and_cycled_A;
end

shape=mean(newcellarray,1);
if ploton
   plot(CSD.point(middle_idx).coords_comp,'g')
   hold on
   plot(shape,'r','LineWidth',3)
    axis equal
end


end


function [ d, R,phi ] = BAM( sum_u, sum_v,fft_conj_u, fft_flip_v )
% From 4-Shape_Averaging/shapemean.m lines 36-49.
%CURVEMETRIC rapidly computes the distance between curves u & v in the
%plane. u & v are 1xN complex vectors
%   Detailed explanation goes here
%sum_u = sum(real(u).^2+imag(u).^2);
%sum_v = sum(real(v).^2+imag(v).^2);
%v_temp=flipud(v);
Xcorr=ifft(fft_conj_u.*fft_flip_v);
Xcorr2=abs(Xcorr);
[A,I]=max(Xcorr2);
phi=atan2(imag(Xcorr(I)),real(Xcorr(I)));
R=I-1;
d=sqrt(sum_u + sum_v - 2*A);
end


function [cx, cy, idx] =getCenterCoordinate(x,y)
% From 4-Shape_Averaging/SpaceSlicer.m lines 195-211 (a nested function there).
% InteractiveShapeSlicer.m lines 366-380 has the same loop without the idx output.
cDist = Inf;
idx=-1;
for i=1:length(x)
    cd=0;
    for j=1:length(x)
         cd =cd+ sqrt((x(i)-x(j))^2+(y(i)-y(j))^2);
    end
    if cd<cDist,
        cx=x(i);
        cy=y(i);
        cDist=cd;
        idx=i;
    end
end
end


function SCORE = getScoreFrom(CellShapeData)
% From 4-Shape_Averaging/InteractiveShapeSlicer.m lines 236-245.
%if isfield(CellShapeData.point,'SCORE')
    SCORE=CellShapeData.point.SCORE;
    N=length(CellShapeData.point);
%else
    for i=1:N
       SCORE(i,:)= CellShapeData.point(i).SCORE;
    end
%end
end


function [bounds, avshapes]=slicey_magoo( CSD,SCORE, vect, num, plotshapes, color )
% From 4-Shape_Averaging/SpaceSlicer.m lines 457-499 (a nested function there;
% it assigns every variable it reads, so it behaves the same as a local function).
avshapes={};
d=length(vect);
Score=SCORE(:,1:d);
vect=vect(:)/norm(vect(:));
proj=Score*vect;
[idx, bounds]=compSliceGrouping(CSD,SCORE, vect, num);

normproj=Score-proj*vect';
normproj_d=sqrt(diag(normproj*normproj'));
if d<=2
    centres=mean([bounds(1:num); bounds(2:(num+1))]);
    centres=centres'*vect';
    centres=centres(:,1)+1i*centres(:,2);
    step=bounds(2)-bounds(1);
else
    centres=1:num;
    step=1;
end
if plotshapes
    for i=1:num
        cellset_idx=find(idx==i);
        if isempty(cellset_idx),
            avshapes{i}=[];
            continue; end
        [~,mid]=min(abs(normproj_d(cellset_idx)));
        avshape=shapemean(CSD,cellset_idx,cellset_idx(mid),0)';
        c=pca([real(avshape) imag(avshape)]);
        theta=atan2(c(2),c(1));
        avshape=avshape*exp(1i*(-theta));
        avshape=-avshape*sign(max(real(avshape))+min(real(avshape)));
        avshape=avshape*exp(1i*(pi/4)); % 45 degree
        avshape=0.5*step*avshape/(1.1*max(abs(avshape)));
        avshapes{i}=avshape;
        plot(avshape+centres(i), 'color', color);
        hold on
    end
    axis equal
    axis xy off
end

end


function  [idx, bounds]=compSliceGrouping( CSD,SCORE, vect, num)
% From 4-Shape_Averaging/SpaceSlicer.m lines 501-514 (a nested function there).
N=length(CSD.point);
d=length(vect);
Score=SCORE(:,1:d);
vect=vect(:)/norm(vect(:));
proj=Score*vect;
M=max(proj);
m=min(proj);
bounds=linspace(m,M,num+1);
idx=ones(N,1);
for i=2:num
    idx(proj>bounds(i))=i;
end
end


function [squareNames, groupNames, matrix, idxMatrix]=calculateAllHistos(CellShapeData,SCORE, x_slices, y_slices)
% From 4-Shape_Averaging/SpaceSlicer.m lines 431-452 (a nested function there).
squareNames={};
groupNames={};
idxMatrix={};
[xIds, ~]=compSliceGrouping( CellShapeData,SCORE,[1,0], x_slices); % compute x slices.
[yIds, ~]=compSliceGrouping( CellShapeData,SCORE,[0,1], y_slices); % compute y slices.
matrix=zeros(y_slices,x_slices,1);

for k = 1:y_slices
    yInd=find(yIds==k);
for j =1:x_slices
    xInd=find(xIds==j);

    ind =intersect(yInd, xInd); % ids that are in both slices.
    idxMatrix{k,j}=ind;
    matrix(k,j,1)= length(ind);
    groupNames{end+1}=char([ 'y_' num2str(k) '_x_' num2str(j)]);
    squareNames{k}{j}=char([ 'y_' num2str(k) '_x_' num2str(j)]);
end

end
end


function com = calculateGravityTrackFrom(handles)
% From 3-ShapeFeatures/CellTrackViewer.m lines 151-170, with the waitbar
% (progress bar) lines removed.
track = handles.track;
com = zeros(length(track.Contours),2);
N=length(track.Contours);
% get dimensions
xmax=0; ymax=0;
for i=1:N
    curve = track.Contours{i};
    xmax = max(xmax, max(curve(:,1)));
    ymax = max(ymax, max(curve(:,2)));
    bw=poly2mask(curve(:,1), curve(:,2), ymax,xmax);
    [y, x] = find( bw );
    com(i,1)=mean(x);
    com(i,2)=mean(y);
end
end


function ids = getIndicesForGroup(BigCellDataStruct, stacks)
% From Utilities/getIndicesForGroup.m lines 2-6.
    stack_indices=getStackIndices(BigCellDataStruct);
    ids =getAllIndicesFor(stack_indices, stacks);
    %ids = sort(unique(cell_indices.*gIds));
end


function stack_indices=getStackIndices(BigCellDataStruct)
% From Utilities/getIndicesForGroup.m lines 8-19.
idx=1;
stack_indices=[];
s=size(BigCellDataStruct);
for i =1:s(2)
    item = BigCellDataStruct(i);
    shapes = size(item.Contours);
    stack_indices(idx:idx+shapes(2)-1)=item.Stack_number;
    idx=idx+shapes(2);
end
stack_indices=stack_indices';
end


function indices =getAllIndicesFor(stack_indices, stacks)
% From Utilities/getIndicesForGroup.m lines 22-28.
indices =zeros(size(stack_indices));
    for i=1:length(stacks)
        idx=find(stack_indices==stacks(i));
        indices(idx)=1;
    end
end
