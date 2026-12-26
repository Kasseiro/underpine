import { tex, type Topic } from './entry.ts'

export const figures: Topic = { id: 'figures', title: 'Figures', entries: [
  { id: 'figure', title: 'Figure: a picture with a caption', names: tex`figure \includegraphics \caption \label`, needs: ['graphicx'],
    text: 'A figure floats: LaTeX puts it where it fits near the text. Put `\\label` after `\\caption`, because the caption makes the number. `example-image` is a stand-in that comes with TeX Live; replace it with your own PDF, PNG or JPG file.',
    code: tex`\begin{figure}[htbp]
  \centering
  \includegraphics[width=0.6\textwidth]{example-image}
  \caption{What the picture shows}
  \label{fig:example}
\end{figure}`, words: 'image picture photo graphic insert add png jpg pdf diagram', see: ['image-size', 'float-position', 'figures-side-by-side', 'references'] },
  { id: 'image-size', title: 'Size, crop and turn a picture', names: 'width= height= scale= trim= angle=', needs: ['graphicx'],
    text: 'A width relative to `\\textwidth` or `\\linewidth` follows the page. `trim` cuts off left, bottom, right and top, and needs `clip`. With both a width and a height, add `keepaspectratio`.',
    code: tex`\includegraphics[width=0.4\linewidth]{example-image-a}
\includegraphics[height=3cm, angle=90]{example-image-b}
\includegraphics[trim=1cm 1cm 1cm 1cm, clip, width=4cm]{example-image-c}`, words: 'resize scale rotate crop bigger smaller image dimension', see: ['figure', 'fit-to-width'] },
  { id: 'image-folder', title: 'Keep pictures in a folder', names: tex`\graphicspath`, place: 'preamble', needs: ['graphicx'],
    text: 'Folders are searched in order. Each needs its own braces and a slash at the end.',
    code: tex`\graphicspath{{figures/}{images/}}`, words: 'path directory location', see: ['figure', 'error-image-not-found'] },
  { id: 'float-position', title: 'Where figures go', names: '[htbp] [H]', needs: ['graphicx', 'float'],
    text: 'The letters say what is allowed: `h` here, `t` top of a page, `b` bottom, `p` a page of floats, and `!` relaxes the limits. Give several, such as `[htbp]`. `[H]` from the `float` package puts it exactly here, which can leave gaps.',
    code: tex`\begin{figure}[H]
  \centering
  \includegraphics[width=0.4\textwidth]{example-image}
  \caption{Exactly here}
\end{figure}`, words: 'here placement float move position force wrong place', see: ['floats-stay', 'warning-float-h', 'figure'] },
  { id: 'floats-stay', title: 'Keep figures inside their section', names: tex`\FloatBarrier`, needs: ['placeins'],
    text: 'No figure or table moves past a barrier. Load `placeins` with the `section` option to put one before every section.',
    code: tex`\FloatBarrier`, words: 'float end of document wander', see: ['float-position', 'page-break', 'error-too-many-floats'] },
  { id: 'figures-side-by-side', title: 'Subfigures side by side', names: tex`subfigure \subcaption`, needs: ['graphicx', 'subcaption'],
    text: 'Each part has its own caption and label. Do not leave an empty line between them, or they end up below each other.',
    code: tex`\begin{figure}[htbp]
  \centering
  \begin{subfigure}{0.45\textwidth}
    \centering
    \includegraphics[width=\linewidth]{example-image-a}
    \caption{Before}
    \label{fig:before}
  \end{subfigure}\hfill
  \begin{subfigure}{0.45\textwidth}
    \centering
    \includegraphics[width=\linewidth]{example-image-b}
    \caption{After}
    \label{fig:after}
  \end{subfigure}
  \caption{The same place before and after}
  \label{fig:both}
\end{figure}`, words: 'two images next to each other multiple panel (a) (b) subfig grid', see: ['two-figures-own-captions', 'figure'] },
  { id: 'two-figures-own-captions', title: 'Two figures next to each other', names: 'minipage', needs: ['graphicx'],
    text: 'With `minipage`, each picture is a figure with its own number.',
    code: tex`\begin{figure}[htbp]
  \centering
  \begin{minipage}{0.45\textwidth}
    \centering
    \includegraphics[width=\linewidth]{example-image-a}
    \caption{First figure}
  \end{minipage}\hfill
  \begin{minipage}{0.45\textwidth}
    \centering
    \includegraphics[width=\linewidth]{example-image-b}
    \caption{Second figure}
  \end{minipage}
\end{figure}`, words: 'side by side images separate numbers', see: ['figures-side-by-side', 'boxes'] },
  { id: 'wrap-figure', title: 'Text around a figure', names: 'wrapfigure', needs: ['graphicx', 'wrapfig'],
    text: 'Put it at the start of a paragraph with enough text beside it, not near a list or a page break. `r` is right and `l` left.',
    code: tex`\begin{wrapfigure}{r}{0.35\textwidth}
  \centering
  \includegraphics[width=\linewidth]{example-image}
  \caption{Beside the text}
\end{wrapfigure}
The text of this paragraph goes on to the left of the picture for as long as the picture lasts, and then takes up the full width again. A paragraph that is too short leaves the picture hanging over the next one, so choose a long one.`, words: 'wrap flow beside float left right image', see: ['figure'] },
  { id: 'wide-figure', title: 'Figure across two columns', names: 'figure* table*', needs: ['graphicx'],
    text: 'In a two-column document the starred form spans both columns. It appears at the top of a page, at the earliest on the next one.',
    code: tex`\begin{figure*}[t]
  \centering
  \includegraphics[width=0.8\textwidth]{example-image}
  \caption{A wide figure}
\end{figure*}`, words: 'full width span twocolumn both columns', see: ['two-column-document', 'figure'] },
  { id: 'caption', title: 'Captions', names: tex`\caption \caption* \captionof`, needs: ['caption'],
    text: 'Text in brackets goes to the list of figures. `\\caption*` has no number. `\\captionof` makes a caption outside a float.',
    code: tex`\begin{figure}
  \centering
  A drawing
  \caption[Short form]{A long caption that says what to see and how to read it.}
\end{figure}

\begin{center}
  Not a float
  \captionof{table}{A caption all the same}
\end{center}`, words: 'title legend description under text', see: ['caption-style', 'list-of-figures'] },
  { id: 'caption-style', title: 'Change how captions look', names: tex`\captionsetup`, place: 'preamble', needs: ['caption'],
    text: 'Sets the size, the label and the alignment for all captions, or for one kind.',
    code: tex`\captionsetup{font=small, labelfont=bf, labelsep=period}
\captionsetup[table]{position=top}`, words: 'font bold label separator small style', see: ['caption', 'babel-names'] },
  { id: 'rotated-figure', title: 'Figure or table on its side', names: 'sidewaysfigure sidewaystable', needs: ['graphicx', 'rotating'],
    text: 'Turns a float with its caption and gives it a page of its own.',
    code: tex`\begin{sidewaysfigure}
  \centering
  \includegraphics[width=0.8\textheight]{example-image}
  \caption{A wide figure on its side}
\end{sidewaysfigure}`, words: 'landscape rotate turn', see: ['rotated-table', 'landscape-page'] },
  { id: 'draw-on-image', title: 'Text on top of a picture', names: 'overpic', needs: ['graphicx', 'xcolor', 'overpic'],
    text: 'Positions count in hundredths of the longer side. The `grid` option shows a ruler while you place things.',
    code: tex`\begin{overpic}[width=6cm]{example-image}
  \put(10,60){\colorbox{white}{A}}
\end{overpic}`, words: 'overlay annotate label image arrows', see: ['tikz-over-image', 'figure'] },
  { id: 'include-pdf', title: 'Pages from another PDF', names: tex`\includepdf`, needs: ['pdfpages'],
    text: 'Adds whole pages, for example a signed form or a published paper. `pages=-` takes all of them.',
    code: tex`\includepdf[pages=-]{example-image-a4}`, words: 'insert attach merge pdf pages', see: ['figure', 'appendix'] },
] }

export const tables: Topic = { id: 'tables', title: 'Tables', entries: [
  { id: 'table', title: 'Table with a caption', names: tex`table tabular \toprule \midrule \bottomrule`, needs: ['booktabs'],
    text: 'Columns are `l` left, `c` centred and `r` right. `&` separates cells and `\\\\` ends a row. `booktabs` gives lines with good spacing; leave out vertical lines. Captions usually go above tables.',
    code: tex`\begin{table}[htbp]
  \centering
  \caption{Results by group}
  \label{tab:results}
  \begin{tabular}{lrr}
    \toprule
    Group & Mean & SD \\
    \midrule
    Control & 4.21 & 0.83 \\
    Treatment & 5.07 & 0.91 \\
    \bottomrule
  \end{tabular}
\end{table}`, words: 'tabular rows columns grid spreadsheet insert', see: ['column-types', 'number-columns', 'merge-columns', 'wide-table', 'long-table'] },
  { id: 'simple-tabular', title: 'Table with lines', names: tex`\hline`, text: 'Without packages, `\\hline` draws a line and `|` a vertical one. For print, `booktabs` looks better.',
    code: tex`\begin{tabular}{|l|c|}
  \hline
  Name & Score \\
  \hline
  Ada & 10 \\
  \hline
\end{tabular}`, words: 'border grid vertical horizontal rule', see: ['table'] },
  { id: 'column-types', title: 'Columns with a fixed width', names: 'p{} m{}', needs: ['array'],
    text: '`p{4cm}` makes a column whose text wraps. `m{4cm}` from `array` also centres it vertically. `>{...}` runs a command in every cell of the column.',
    code: tex`\begin{tabular}{l >{\raggedright\arraybackslash}p{5cm}}
  Term & Meaning \\
  Float & A figure or table that LaTeX places where there is room \\
\end{tabular}`, words: 'wrap text width paragraph cell multiline line break', see: ['wide-table', 'cell-line-break'] },
  { id: 'wide-table', title: 'Table as wide as the page', names: 'tabularx X', needs: ['tabularx', 'booktabs'],
    text: 'Columns of type `X` share the space that is left, and their text wraps.',
    code: tex`\begin{tabularx}{\textwidth}{lX}
  \toprule
  Theme & Example \\
  \midrule
  Trust & A longer answer that needs to run over more than one line to be shown in full in the table. \\
  \bottomrule
\end{tabularx}`, words: 'full width stretch textwidth fit wrap', see: ['column-types', 'fit-to-width', 'long-table'] },
  { id: 'long-table', title: 'Table over several pages', names: tex`longtable \endhead \endfirsthead`, needs: ['longtable', 'booktabs'],
    text: 'It is not a float, so it stands alone without `table`. Rows before `\\endhead` are repeated on every page.',
    code: tex`\begin{longtable}{lr}
  \caption{A long table} \\
  \toprule
  Item & Value \\
  \midrule
  \endfirsthead
  \toprule
  Item & Value \\
  \midrule
  \endhead
  \bottomrule
  \endfoot
  First & 1 \\
  Second & 2 \\
\end{longtable}`, words: 'page break multi-page multipage split continue xltabular', see: ['table', 'wide-table'] },
  { id: 'number-columns', title: 'Numbers lined up at the decimal point', names: 'S siunitx table-format', needs: ['siunitx', 'booktabs'],
    text: 'An `S` column lines numbers up. `table-format=2.3` leaves room for two digits before and three after the point. Put text cells, such as headings, in braces.',
    code: tex`\begin{tabular}{l S[table-format=2.3] S[table-format=1.2(2)]}
  \toprule
  Sample & {Mass (g)} & {Ratio} \\
  \midrule
  A & 12.5 & 1.05(3) \\
  B & 3.125 & 0.98(12) \\
  \bottomrule
\end{tabular}`, words: 'align decimal dot numeric column uncertainty', see: ['table', 'numbers', 'pkg-siunitx'] },
  { id: 'merge-columns', title: 'Merge columns', names: tex`\multicolumn \cmidrule`, needs: ['booktabs'],
    text: '`\\multicolumn` takes the number of columns, the alignment and the text. `\\cmidrule(lr){2-3}` draws a line under some columns only.',
    code: tex`\begin{tabular}{lcc}
  \toprule
  & \multicolumn{2}{c}{Score} \\
  \cmidrule(lr){2-3}
  Group & Before & After \\
  \midrule
  A & 3 & 5 \\
  \bottomrule
\end{tabular}`, words: 'span colspan combine join heading group', see: ['merge-rows', 'table'] },
  { id: 'merge-rows', title: 'Merge rows', names: tex`\multirow`, needs: ['multirow', 'booktabs'],
    text: 'Give the number of rows, the width (`*` for as wide as the text) and the text. Leave the cells below empty.',
    code: tex`\begin{tabular}{llr}
  \toprule
  City & Year & Count \\
  \midrule
  \multirow{2}{*}{Turku} & 2023 & 14 \\
                         & 2024 & 17 \\
  \bottomrule
\end{tabular}`, words: 'span rowspan combine vertical cells', see: ['merge-columns'] },
  { id: 'cell-line-break', title: 'Line break in a cell', names: tex`\makecell \thead`, needs: ['makecell'],
    text: 'In an ordinary cell `\\\\` ends the row. `\\makecell` allows breaks inside.',
    code: tex`\begin{tabular}{lc}
  \thead{Name} & \thead{Mean \\ (per day)} \\
  Ada & \makecell{12 \\ rising} \\
\end{tabular}`, words: 'newline multi-line multiline cell header', see: ['column-types'] },
  { id: 'table-colour', title: 'Coloured rows and cells', names: tex`\rowcolor \cellcolor`, needs: ['xcolor', 'colortbl'],
    text: '`\\rowcolor` stands first in its row. For stripes, load `xcolor` with the `table` option and use `\\rowcolors{2}{gray!10}{white}` before the table.',
    code: tex`\begin{tabular}{lr}
  \rowcolor{gray!20} Name & Score \\
  Ada & 10 \\
  Alan & \cellcolor{yellow!40}9 \\
\end{tabular}`, words: 'shade background stripes zebra alternating color grey gray', see: ['table', 'colour-text'] },
  { id: 'table-spacing', title: 'Space in tables', names: tex`\arraystretch \tabcolsep \addlinespace`, needs: ['booktabs'],
    text: '`\\arraystretch` stretches the rows, `\\tabcolsep` is half the gap between columns, and `\\addlinespace` adds a little room between two rows.',
    code: tex`{\renewcommand{\arraystretch}{1.3}
\setlength{\tabcolsep}{10pt}
\begin{tabular}{lr}
  One & 1 \\
  \addlinespace
  Two & 2 \\
\end{tabular}}`, words: 'row height padding gap cell margin', see: ['table'] },
  { id: 'fit-to-width', title: 'Shrink a table to fit', names: tex`\resizebox adjustbox`, needs: ['adjustbox', 'booktabs'],
    text: '`max width` shrinks the table only when it is too wide. Letters shrink with it, so first try a smaller font, fewer columns or `tabularx`.',
    code: tex`\begin{adjustbox}{max width=\textwidth}
  \begin{tabular}{lrrr}
    \toprule
    Name & First & Second & Third \\
    \midrule
    A & 1 & 2 & 3 \\
    \bottomrule
  \end{tabular}
\end{adjustbox}`, words: 'too wide resize scale overflow margin', see: ['wide-table', 'rotated-table', 'warning-overfull'] },
  { id: 'rotated-table', title: 'Wide table on its side', names: 'sidewaystable', needs: ['rotating', 'booktabs'],
    text: 'Gives the table a turned page of its own.',
    code: tex`\begin{sidewaystable}
  \centering
  \caption{A wide table}
  \begin{tabular}{lrrrrrr}
    \toprule
    Item & Jan & Feb & Mar & Apr & May & Jun \\
    \midrule
    A & 1 & 2 & 3 & 4 & 5 & 6 \\
    \bottomrule
  \end{tabular}
\end{sidewaystable}`, words: 'landscape rotate sideways', see: ['landscape-page', 'fit-to-width'] },
  { id: 'rotated-heading', title: 'Turned column headings', names: tex`\rotatebox`, needs: ['graphicx'],
    text: 'Saves width when headings are longer than the cells below them.',
    code: tex`\begin{tabular}{lcc}
  Name & \rotatebox{90}{Attended} & \rotatebox{90}{Passed} \\
  Ada & yes & yes \\
\end{tabular}`, words: 'vertical header rotate angle', see: ['rotated-table'] },
  { id: 'csv-table', title: 'Table from a CSV file', names: tex`\pgfplotstabletypeset`, needs: ['booktabs', 'pgfplotstable'], preamble: tex`\pgfplotsset{compat=1.18}`,
    text: 'Reads numbers from a file, or from the text itself as here. Name a file in place of the rows to read that.',
    code: tex`\pgfplotstabletypeset[
  col sep=comma,
  every head row/.style={before row=\toprule, after row=\midrule},
  every last row/.style={after row=\bottomrule},
]{
x,y
1,2.5
2,3.75
}`, words: 'import data excel spreadsheet external file', see: ['plot-data', 'table'] },
  { id: 'diagonal-cell', title: 'Cell split by a diagonal', names: tex`\diagbox`, needs: ['diagbox'],
    text: 'Names both the rows and the columns in the corner cell.',
    code: tex`\begin{tabular}{|l|c|c|}
  \hline
  \diagbox{Day}{Room} & A & B \\
  \hline
  Monday & 3 & 4 \\
  \hline
\end{tabular}`, words: 'slash corner header', see: ['simple-tabular'] },
  { id: 'modern-table', title: 'Tables with settings apart from the content', names: 'tblr tabularray', needs: ['tabularray'], preamble: tex`\UseTblrLibrary{booktabs}`,
    text: '`tabularray` can do what several older packages do together: merged cells, colours, widths and lines, set by keys at the top.',
    code: tex`\begin{tblr}{
  colspec = {lX[c]r},
  width = 0.8\textwidth,
  row{1} = {font=\bfseries},
}
  \toprule
  Name & Note & Score \\
  \midrule
  Ada & A cell that may be long & 10 \\
  \bottomrule
\end{tblr}`, words: 'tabularray new keys style', see: ['table'] },
] }
