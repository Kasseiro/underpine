import { tex, type Topic } from './entry.ts'

export const code: Topic = { id: 'code', title: 'Code and algorithms', entries: [
  { id: 'inline-code', title: 'Code in a line of text', names: tex`\verb`, text: 'Pick any character that is not in the code to mark both ends. `\\verb` does not work inside the argument of another command, such as a heading or a footnote; use `\\texttt` there.', code: tex`Run \verb|rm -r $HOME/tmp_files| to clean up.`, words: 'verbatim literal monospace special characters', see: ['verbatim', 'monospace', 'special-characters'] },
  { id: 'verbatim', title: 'Text exactly as typed', names: 'verbatim', text: 'Keeps line breaks and special characters. Nothing inside is read as LaTeX.', code: tex`\begin{verbatim}
if x < 10 && y_1 > 0:
    print("100%")
\end{verbatim}`, words: 'raw literal code output terminal', see: ['code-listing', 'verbatim-frame', 'inline-code'] },
  { id: 'verbatim-frame', title: 'Verbatim with a frame and line numbers', names: 'Verbatim', needs: ['fancyvrb'], text: 'Note the capital V. `\\VerbatimInput{file}` reads a file.', code: tex`\begin{Verbatim}[frame=single, numbers=left, fontsize=\small]
first line
second line
\end{Verbatim}`, words: 'fancyvrb border numbers', see: ['verbatim'] },
  { id: 'code-listing', title: 'Code listing', names: tex`lstlisting listings`, needs: ['listings'], text: 'Knows many languages, such as Python, C, Java, R, SQL and Matlab, and needs no outside program.', code: tex`\begin{lstlisting}[language=Python, caption={A greeting}, label={lst:greeting}]
def greet(name):
    # Say hello
    return "Hello, " + name
\end{lstlisting}`, words: 'source code program python java r highlight syntax snippet', see: ['listing-style', 'listing-file', 'minted'] },
  { id: 'listing-style', title: 'Style of code listings', names: tex`\lstset`, place: 'preamble', needs: ['xcolor', 'listings'], text: 'Settings for all listings. `literate` lets accented letters through, which `listings` cannot read by itself with pdfLaTeX.', code: tex`\lstset{
  basicstyle = \ttfamily\small,
  keywordstyle = \color{teal!70!black},
  commentstyle = \color{gray}\itshape,
  numbers = left,
  numberstyle = \tiny\color{gray},
  breaklines = true,
  showstringspaces = false,
  literate = {ä}{{\"a}}1 {ö}{{\"o}}1 {é}{{\'e}}1,
}`, words: 'colour color font line numbers wrap theme', see: ['code-listing'] },
  { id: 'listing-file', title: 'Code from a file', names: tex`\lstinputlisting`, place: 'elsewhere', needs: ['listings'], text: 'Reads the code from a file in the project, so the listing never goes out of date. `firstline` and `lastline` pick a part. Change the name to a file you have.', code: tex`\lstinputlisting[language=Python, firstline=1, lastline=20]{code/analysis.py}`, words: 'external import include source', see: ['code-listing'], untested: 'It needs a file of yours.' },
  { id: 'minted', title: 'Listing with minted', names: tex`minted \mint \inputminted`, needs: ['minted'], text: '`minted` colours code with the Python program Pygments, which gives better results than `listings`. To start it, LaTeX must be allowed to run other programs. A document with that right can do anything you can, so Underpine keeps it off until you allow it for the project in Settings. Allow it only if you trust every file in the project.', code: tex`\begin{minted}[linenos, fontsize=\small]{python}
def greet(name):
    return f"Hello, {name}"
\end{minted}`, words: 'pygments shell escape trust syntax highlight', see: ['code-listing', 'error-shell-escape'], untested: 'It has to run another program.' },
  { id: 'algorithm', title: 'Algorithm as pseudocode', names: 'algorithm algorithmic algpseudocode', needs: ['algorithm', 'algpseudocode'], text: '`algorithm` is the float with a caption and `algorithmic` the steps. `[1]` numbers every line.', code: tex`\begin{algorithm}
  \caption{Largest number in a list}
  \label{alg:max}
  \begin{algorithmic}[1]
    \Require a list $a_1, \dots, a_n$
    \Ensure the largest number $m$
    \State $m \gets a_1$
    \For{$i = 2, \dots, n$}
      \If{$a_i > m$}
        \State $m \gets a_i$ \Comment{a new largest}
      \EndIf
    \EndFor
    \State \Return $m$
  \end{algorithmic}
\end{algorithm}`, words: 'pseudo code steps for while if loop algorithmicx', see: ['algorithm-while', 'algorithm2e'] },
  { id: 'algorithm-while', title: 'Loops and functions in pseudocode', names: tex`\While \Repeat \Function \Call`, needs: ['algpseudocode'], text: 'The steps can also stand without the float.', code: tex`\begin{algorithmic}[1]
  \Function{Gcd}{$a, b$}
    \While{$b \neq 0$}
      \State $(a, b) \gets (b, a \bmod b)$
    \EndWhile
    \State \Return $a$
  \EndFunction
  \State \Call{Gcd}{$12, 18$}
\end{algorithmic}`, words: 'while repeat until procedure function call', see: ['algorithm'] },
  { id: 'algorithm2e', title: 'Algorithm with algorithm2e', names: tex`algorithm2e \KwIn \KwOut \ForEach`, needs: ['algorithm2e'], text: 'Another way to write pseudocode, with braces in place of end commands. It cannot be loaded together with `algorithm`.', code: tex`\begin{algorithm}
  \KwIn{a list $a_1, \dots, a_n$}
  \KwOut{the sum $s$}
  $s \leftarrow 0$\;
  \For{$i \leftarrow 1$ \KwTo $n$}{
    \lIf{$a_i > 0$}{$s \leftarrow s + a_i$}
  }
  \Return{$s$}\;
  \caption{Sum of the positive numbers}
\end{algorithm}`, words: 'pseudocode', see: ['algorithm'] },
] }

export const tikz: Topic = { id: 'drawing', title: 'Drawings and plots', entries: [
  { id: 'tikz-basics', group: 'TikZ', title: 'Lines, shapes and text', names: tex`tikzpicture \draw \node \fill`, needs: ['tikz'], text: 'Coordinates are in centimetres unless you say otherwise. Every command ends with a semicolon.', code: tex`\begin{tikzpicture}
  \draw (0,0) -- (3,0) -- (3,2) -- cycle;
  \draw[thick, dashed] (0,2) circle (0.5);
  \fill[gray!30] (4,0) rectangle (5,2);
  \node at (4.5,1) {Text};
\end{tikzpicture}`, words: 'draw picture diagram vector graphics shape line circle rectangle', see: ['tikz-arrows', 'tikz-nodes', 'tikz-curves', 'error-tikz-semicolon'] },
  { id: 'tikz-arrows', group: 'TikZ', title: 'Arrows and line styles', names: '-> Stealth', needs: ['tikz'], preamble: tex`\usetikzlibrary{arrows.meta}`, text: '`arrows.meta` has more arrow tips, whose size can be set.', code: tex`\begin{tikzpicture}
  \draw[->] (0,0) -- (2,0);
  \draw[<->, thick, dotted] (0,-0.5) -- (2,-0.5);
  \draw[-{Stealth[length=3mm]}, line width=1pt] (0,-1) -- (2,-1);
\end{tikzpicture}`, words: 'arrowhead tip thick dashed dotted line width', see: ['tikz-basics'] },
  { id: 'tikz-nodes', group: 'TikZ', title: 'Boxes joined by arrows', names: tex`\node flowchart positioning`, needs: ['tikz'], preamble: tex`\usetikzlibrary{positioning}`, text: 'Name each node and place it relative to another. `positioning` measures from edge to edge.', code: tex`\begin{tikzpicture}[
  box/.style = {draw, rounded corners, minimum width=2cm, minimum height=8mm},
  node distance = 12mm,
]
  \node[box] (collect) {Collect};
  \node[box, right=of collect] (clean) {Clean};
  \node[box, below=of clean] (analyse) {Analyse};
  \draw[->] (collect) -- (clean);
  \draw[->] (clean) -- node[right] {weekly} (analyse);
\end{tikzpicture}`, words: 'flow chart flowchart process diagram block network graph', see: ['tikz-arrows', 'tikz-styles', 'tikz-tree'] },
  { id: 'tikz-styles', group: 'TikZ', title: 'Styles for reuse', names: tex`\tikzset .style`, place: 'preamble', needs: ['tikz'], text: 'Define looks once and use them in every picture.', code: tex`\tikzset{
  box/.style = {draw, rounded corners, fill=gray!10},
  every picture/.style = {line width=0.6pt},
}`, words: 'theme default common settings', see: ['tikz-nodes'] },
  { id: 'tikz-curves', group: 'TikZ', title: 'Curves and functions', names: 'controls bend plot', needs: ['tikz'], text: '`bend` curves a line between two points, `controls` makes a Bézier curve, and `plot` draws a function. Use `pgfplots` for graphs with axes.', code: tex`\begin{tikzpicture}
  \draw (0,0) to[bend left] (2,0);
  \draw (0,-1) .. controls (1,0) and (2,-2) .. (3,-1);
  \draw[domain=0:3, samples=50] plot (\x, {-2 + 0.3*sin(\x r)});
  \draw (4,0) arc[start angle=0, end angle=180, radius=0.5];
\end{tikzpicture}`, words: 'bezier arc bent function smooth', see: ['plot-function', 'tikz-basics'] },
  { id: 'tikz-loop', group: 'TikZ', title: 'Repeat with a loop', names: tex`\foreach`, needs: ['tikz'], text: 'Dots fill in the rest of a list.', code: tex`\begin{tikzpicture}
  \draw[gray!40] (0,0) grid (4,2);
  \foreach \x in {0,1,...,4}
    \node[below] at (\x,0) {\x};
\end{tikzpicture}`, words: 'for each grid axis ticks', see: ['tikz-basics'] },
  { id: 'tikz-tree', group: 'TikZ', title: 'Tree', names: 'child', needs: ['tikz'], text: 'For larger trees, such as in linguistics, the `forest` package spaces the branches by itself.', code: tex`\begin{tikzpicture}[level distance=12mm, sibling distance=22mm]
  \node {Root}
    child { node {Left} }
    child { node {Right}
      child { node {Leaf} }
    };
\end{tikzpicture}`, words: 'hierarchy organisation chart parse syntax tree', see: ['forest-tree', 'tikz-nodes'] },
  { id: 'forest-tree', group: 'TikZ', title: 'Tree that spaces itself', names: 'forest', needs: ['forest'], text: 'Each pair of brackets is a node with its children inside.', code: tex`\begin{forest}
  [S
    [NP [the cat]]
    [VP [V [sees]] [NP [a bird]]]
  ]
\end{forest}`, words: 'syntax linguistics parse hierarchy', see: ['tikz-tree'] },
  { id: 'tikz-over-image', group: 'TikZ', title: 'Draw on top of a picture', names: 'overlay', needs: ['tikz'], text: 'Inside the `scope`, coordinates run from 0 to 1 across the picture.', code: tex`\begin{tikzpicture}
  \node[anchor=south west, inner sep=0] (image) {\includegraphics[width=6cm]{example-image}};
  \begin{scope}[x={(image.south east)}, y={(image.north west)}]
    \draw[red, thick] (0.5,0.5) circle (0.1);
    \draw[red, ->] (0.8,0.9) -- (0.6,0.6);
  \end{scope}
\end{tikzpicture}`, words: 'annotate image arrow label overlay', see: ['draw-on-image'] },
  { id: 'gantt', group: 'TikZ', title: 'Gantt chart', names: 'ganttchart', needs: ['pgfgantt'], text: 'A schedule with bars and milestones, for project plans.', code: tex`\begin{ganttchart}[hgrid, vgrid]{1}{8}
  \gantttitlelist{1,...,8}{1} \\
  \ganttbar{Read}{1}{3} \\
  \ganttbar{Write}{3}{7} \\
  \ganttmilestone{Done}{8}
\end{ganttchart}`, words: 'timeline schedule plan project time', see: ['tikz-nodes'] },
  { id: 'circuit', group: 'TikZ', title: 'Circuit diagram', names: 'circuitikz', needs: ['circuitikz'], text: 'Parts are placed along a line with `to[...]`: `R` a resistor, `C` a capacitor, `battery1` a battery.', code: tex`\begin{circuitikz}
  \draw (0,0) to[battery1, l=$U$] (0,2)
              to[R, l=$R$] (3,2)
              to[C, l=$C$] (3,0) -- (0,0);
\end{circuitikz}`, words: 'electronics resistor capacitor electrical', see: ['tikz-basics'] },
  { id: 'plot-function', group: 'Plots', title: 'Plot a function', names: tex`axis \addplot`, needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}`, text: 'Angles are in degrees, so write `deg(x)` in `sin` and `cos`. `compat` keeps the look the same in later versions.', code: tex`\begin{tikzpicture}
  \begin{axis}[xlabel=$x$, ylabel=$y$, domain=0:6.28, samples=100]
    \addplot[thick, blue] {sin(deg(x))};
    \addlegendentry{$\sin x$}
    \addplot[thick, dashed, red] {cos(deg(x))};
    \addlegendentry{$\cos x$}
  \end{axis}
\end{tikzpicture}`, words: 'graph chart curve axes legend pgfplots', see: ['plot-data', 'plot-bars', 'plot-axis'] },
  { id: 'plot-data', group: 'Plots', title: 'Plot data points', names: tex`\addplot table coordinates`, needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}`, text: 'Type the points, or read a file with `\\addplot table[x=time, y=value, col sep=comma] {data.csv};`.', code: tex`\begin{tikzpicture}
  \begin{axis}[xlabel=Time, ylabel=Value]
    \addplot[only marks] coordinates {(1,2) (2,3.5) (3,3) (4,5)};
    \addplot[thick, no marks] coordinates {(1,2.1) (4,4.7)};
  \end{axis}
\end{tikzpicture}`, words: 'scatter line chart csv file measurement', see: ['plot-function', 'plot-errors', 'csv-table'] },
  { id: 'plot-bars', group: 'Plots', title: 'Bar chart', names: 'ybar', needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}`, text: '`symbolic x coords` puts words on the axis. Use `xbar` for bars that lie down.', code: tex`\begin{tikzpicture}
  \begin{axis}[
    ybar,
    ymin = 0,
    symbolic x coords = {Mon, Tue, Wed},
    xtick = data,
    nodes near coords,
  ]
    \addplot coordinates {(Mon,3) (Tue,7) (Wed,5)};
  \end{axis}
\end{tikzpicture}`, words: 'column histogram graph', see: ['plot-data', 'plot-histogram'] },
  { id: 'plot-histogram', group: 'Plots', title: 'Histogram', names: 'hist', needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}
\usepgfplotslibrary{statistics}`, text: 'Counts raw values into bins. The `statistics` library also has box plots.', code: tex`\begin{tikzpicture}
  \begin{axis}[ybar interval, ymin=0]
    \addplot[hist={bins=4}] table[row sep=\\, y index=0] {
      value\\ 1\\ 2\\ 2\\ 3\\ 3\\ 3\\ 4\\ 5\\
    };
  \end{axis}
\end{tikzpicture}`, words: 'distribution bins frequency boxplot', see: ['plot-bars'] },
  { id: 'plot-errors', group: 'Plots', title: 'Error bars', names: 'error bars', needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}`, text: 'The size of the error follows each point after `+-`.', code: tex`\begin{tikzpicture}
  \begin{axis}
    \addplot+[error bars/.cd, y dir=both, y explicit]
      coordinates {(1,2) +- (0,0.3) (2,3) +- (0,0.5) (3,2.5) +- (0,0.2)};
  \end{axis}
\end{tikzpicture}`, words: 'uncertainty standard deviation confidence', see: ['plot-data'] },
  { id: 'plot-axis', group: 'Plots', title: 'Axis settings', names: 'xmin xmax xtick ymode legend', needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}`, text: 'Limits, ticks, grid, a logarithmic scale and the place of the legend all go in the brackets after `axis`.', code: tex`\begin{tikzpicture}
  \begin{axis}[
    width = 0.7\textwidth, height = 5cm,
    xmin = 0, xmax = 5, xtick = {0,1,...,5},
    ymode = log,
    grid = major,
    legend pos = north west,
  ]
    \addplot[domain=0:5] {exp(x)};
    \legend{$e^x$}
  \end{axis}
\end{tikzpicture}`, words: 'log logarithmic scale range size legend grid tick label', see: ['plot-function'] },
  { id: 'plot-surface', group: 'Plots', title: 'Surface in three dimensions', names: tex`\addplot3 surf`, needs: ['pgfplots'], preamble: tex`\pgfplotsset{compat=1.18}`, text: 'Many samples make compiling slow. `mesh` draws only the lines.', code: tex`\begin{tikzpicture}
  \begin{axis}[view={30}{40}]
    \addplot3[surf, domain=-2:2, samples=15] {exp(-x^2 - y^2)};
  \end{axis}
\end{tikzpicture}`, words: '3d three dimensional mesh', see: ['plot-function'] },
] }
