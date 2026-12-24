function average_selection(analysisFolder, csvFile, outFile)
%AVERAGE_SELECTION  MATLAB's Explorer average of a selection saved by the web viewer.
%
%   average_selection(ANALYSISFOLDER, CSVFILE, OUTFILE) reads the selection
%   CSV that the web viewer's Explorer saves ("Save selection CSV"), and
%   computes what MATLAB's Interactive Shape Slicer computes for the same
%   shapes (InteractiveShapeSlicer.m, genFig_ClickedCallback):
%
%     - the reference shape: the medoid of SCORE(:,1:2) over the selection
%       (getCenterCoordinate, the first of any tie);
%     - the average shape: shapemean(CellShapeData, selection, reference, 0).
%
%   It writes OUTFILE (JSON: the indices, the reference and the average) and
%   a figure beside it (OUTFILE with .png): the average in the Explorer's
%   orange and the reference dashed. Compare them with the viewer's using
%       npm run validate -- --selection <csv> --matlab <json>
%
%   The CSV's indices are 1-based, as in MATLAB (column "index"; lines
%   starting with # are comments). The folder must contain
%   CellShapeData_med.mat or CellShapeData_slim.mat. No toolbox is needed.
%
%   Example:
%       average_selection('C:\data\experiment1', 'selection-1.csv', 'selection-1-matlab.json')
%
%   Author: Claude (Opus 5.5, claude-opus-5-5), working as developer A,
%   2026-12-24 (ticket U2). The ShapeSpaceExplorer functions at the end are
%   copied unchanged, as in export_golden.m, so this runs without the
%   repository on the MATLAB path; check_copied_functions.py checks them.

SCRIPT_VERSION = '1.0.0';
tAll = tic;
if nargin ~= 3
    error('average_selection:usage', ...
        'Usage: average_selection(''<analysis folder>'', ''<selection>.csv'', ''<output>.json'')');
end
analysisFolder = char(analysisFolder);
csvFile = char(csvFile);
outFile = char(outFile);
say('average_selection %s started.', SCRIPT_VERSION);

% 1. The selection
[idx, header] = readSelection(csvFile);
say('%d shapes in %s.', numel(idx), csvFile);
if ~issorted(idx)
    say('NOTE: the indices are not in ascending order; sorting them, as the Explorer brushes them in plot order.');
    idx = sort(idx);
end

% 2. The data
if exist(analysisFolder, 'dir') ~= 7
    error('average_selection:noFolder', 'Folder not found: %s', analysisFolder);
end
medFile = fullfile(analysisFolder, 'CellShapeData_med.mat');
slimFile = fullfile(analysisFolder, 'CellShapeData_slim.mat');
if exist(medFile, 'file') == 2
    csdFile = medFile;
elseif exist(slimFile, 'file') == 2
    csdFile = slimFile;
else
    error('average_selection:noShapeFile', ...
        'Neither CellShapeData_med.mat nor CellShapeData_slim.mat is in %s.', analysisFolder);
end
say('Loading %s (this can take several minutes) ...', csdFile);
S = load(csdFile, 'CellShapeData');
if ~isfield(S, 'CellShapeData')
    error('average_selection:badFile', 'No variable CellShapeData in %s.', csdFile);
end
CSD = S.CellShapeData;
clear S
N = length(CSD.point);
if any(idx < 1) || any(idx > N) || any(idx ~= round(idx))
    error('average_selection:badIndex', ...
        'The CSV has indices outside 1 to %d: is it from another dataset? Its header: %s', N, header);
end
if ~all(isfield(CSD.point, {'sum_curve', 'fft_conj', 'fft_flip'}))
    say('The FFT fields are not in this file: computing them ...');
    CSD = addFftFields(CSD);
end

% 3. The Explorer's rule
SCORE = getScoreFrom(CSD);
x = SCORE(idx, 1);
y = SCORE(idx, 2);
say('Finding the medoid of %d shapes ...', numel(idx));
[~, ~, ix] = getCenterCoordinate(x, y);
ref = idx(ix);
say('Reference shape %d. Averaging ...', ref);
avshape = shapemean(CSD, idx, ref, 0);

% 4. The JSON file
out = struct();
out.format = 'sse-matlab-selection';
out.format_version = 1;
out.csv = csvFile;
out.csv_dataset = header;
out.shape_file = csdFile;
out.n = numel(idx);
out.indices = idx(:)';
out.reference_index = ref;
out.reference_position_in_set = ix;
out.mean = avshape;
out.reference_outline = CSD.point(ref).coords_comp(:).';
out.meta = struct();
out.meta.script = 'average_selection.m';
out.meta.script_version = SCRIPT_VERSION;
out.meta.matlab_release = version('-release');
out.meta.created = datestr(now, 'yyyy-mm-ddTHH:MM:SS');
out.meta.index_base = 1;
out.meta.seconds_total = toc(tAll);
fid = fopen(outFile, 'w', 'n', 'UTF-8');
if fid < 0
    error('average_selection:cannotWrite', 'Cannot write the output file %s.', outFile);
end
fprintf(fid, '%s\n', toJson(out, ''));
fclose(fid);

% 5. The figure, as the Explorer draws the average (orange, 3 points wide)
[folder, name] = fileparts(outFile);
pngFile = fullfile(folder, [name '.png']);
fig = figure('Visible', 'off', 'Color', 'w');
plot(CSD.point(ref).coords_comp, '--', 'Color', [31 78 121] / 255, 'LineWidth', 1.5);
hold on
plot(avshape, 'Color', [237 94 48] / 255, 'LineWidth', 3);
axis equal
axis off
title(sprintf('Average of %d shapes; reference shape %d', numel(idx), ref));
legend({'Reference', 'Average'}, 'Location', 'southoutside', 'Orientation', 'horizontal');
print(fig, pngFile, '-dpng', '-r150');
close(fig);
say('Done in %.0f s. Wrote %s and %s. Please send both to A.', toc(tAll), outFile, pngFile);
end


function [idx, header] = readSelection(csvFile)
% The "index" column of the viewer's selection CSV (1-based); # lines are
% comments, and the "# dataset:" line is kept to record where it came from.
fid = fopen(csvFile, 'r', 'n', 'UTF-8');
if fid < 0
    error('average_selection:noCsv', 'Cannot open %s.', csvFile);
end
cleanup = onCleanup(@() fclose(fid));
header = '';
column = 0;
values = [];
while true
    line = fgetl(fid);
    if ~ischar(line)
        break;
    end
    line = strtrim(line);
    if isempty(line)
        continue;
    end
    if line(1) == '#'
        if strncmp(line, '# dataset:', 10)
            header = strtrim(line(11:end));
        end
        continue;
    end
    cells = strtrim(strsplit(line, ','));
    if column == 0
        column = find(strcmp(cells, 'index'), 1);
        if isempty(column)
            error('average_selection:noIndex', 'The header row of %s has no "index" column.', csvFile);
        end
        continue;
    end
    values(end + 1) = str2double(cells{column}); %#ok<AGROW>
end
if column == 0 || isempty(values)
    error('average_selection:empty', '%s lists no shapes.', csvFile);
end
if any(isnan(values))
    error('average_selection:badIndex', '%s has an index that is not a number.', csvFile);
end
idx = values(:)';
end


% ===========================================================================
% Helpers, as in export_golden.m.
% ===========================================================================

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

% ===========================================================================
% Copied from ShapeSpaceExplorer. The code is unchanged except: a first
% comment line giving the source file and lines; an "end" closing the
% function where the original had none (this file needs one on every
% function).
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
