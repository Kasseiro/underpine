import { tex, type Topic } from './entry.ts'

export const maths: Topic = { id: 'maths', title: 'Maths', entries: [
  { id: 'inline-maths', group: 'Writing formulas', title: 'Formula in a line of text', names: tex`$ \( \)`, text: 'Put it between dollar signs, or between `\\(` and `\\)`.', code: tex`Let $x$ be a number with $x^2 = 2$.`, words: 'inline math mode dollar equation', see: ['display-maths', 'error-missing-dollar'] },
  { id: 'display-maths', group: 'Writing formulas', title: 'Formula on its own line', names: tex`\[ \]`, text: 'No number. Do not use `$$`, which gives the wrong spacing. Leave no empty line before or inside it.', code: tex`\[
  E = mc^2
\]`, words: 'display equation unnumbered block centre', see: ['equation', 'inline-maths'] },
  { id: 'equation', group: 'Writing formulas', title: 'Numbered equation', names: tex`equation \label \eqref`, needs: ['amsmath'], text: '`\\eqref` prints the number in brackets. The starred form `equation*` has no number.', code: tex`\begin{equation}
  \label{eq:area}
  A = \pi r^2
\end{equation}
Equation~\eqref{eq:area} gives the area.`, words: 'number formula reference label math', see: ['align', 'references', 'equation-tag', 'number-within'] },
  { id: 'align', group: 'Writing formulas', title: 'Equations lined up', names: 'align align*', needs: ['amsmath'], text: '`&` marks where the lines meet, usually before the equals sign. `\\\\` ends a line, but not the last one. `\\notag` removes the number of one line.', code: tex`\begin{align}
  f(x) &= (x + 1)^2 \\
       &= x^2 + 2x + 1 \notag
\end{align}`, words: 'aligned multiple lines several equations derivation steps eqnarray', see: ['split-equation', 'gather', 'error-misplaced-alignment'] },
  { id: 'gather', group: 'Writing formulas', title: 'Several centred equations', names: 'gather gather*', needs: ['amsmath'], text: 'Each line is centred and gets its own number.', code: tex`\begin{gather}
  a + b = c \\
  d = e
\end{gather}`, words: 'multiple lines centred', see: ['align'] },
  { id: 'split-equation', group: 'Writing formulas', title: 'One number for several lines', names: 'split', needs: ['amsmath'], text: '`split` goes inside `equation` and lines up like `align`, with one number for the whole.', code: tex`\begin{equation}
  \begin{split}
    S &= 1 + 2 + 3 + 4 \\
      &= 10
  \end{split}
\end{equation}`, words: 'aligned multi-line single number', see: ['align', 'long-equation'] },
  { id: 'long-equation', group: 'Writing formulas', title: 'Break a long equation', names: 'multline', needs: ['amsmath'], text: 'The first line goes to the left and the last to the right. Break before a plus or a minus.', code: tex`\begin{multline}
  p(x) = 3x^6 + 14x^5y + 590x^4y^2 + 19x^3y^3 \\
  - 12x^2y^4 - 12xy^5 + 2y^6 - a^3b^3
\end{multline}`, words: 'too long split wrap line multiline', see: ['split-equation', 'warning-overfull'] },
  { id: 'subequations', group: 'Writing formulas', title: 'Equations numbered 1a, 1b', names: 'subequations', needs: ['amsmath'], text: 'A label on the group gives the shared number, and one on each line its letter.', code: tex`\begin{subequations}
  \label{eq:system}
  \begin{align}
    x + y &= 3 \label{eq:system-a} \\
    x - y &= 1 \label{eq:system-b}
  \end{align}
\end{subequations}`, words: 'letters group numbering system', see: ['align', 'equation'] },
  { id: 'equation-tag', group: 'Writing formulas', title: 'Your own equation label', names: tex`\tag \notag`, needs: ['amsmath'], text: 'Replaces the number with text. `\\eqref` then prints that text.', code: tex`\begin{equation}
  a^2 + b^2 = c^2 \tag{P}
\end{equation}`, words: 'custom number name star', see: ['equation'] },
  { id: 'text-between-equations', group: 'Writing formulas', title: 'Words inside maths', names: tex`\text \intertext`, needs: ['amsmath'], text: '`\\text` sets words in the text font; type the spaces you want. `\\intertext` puts a line of text between aligned lines.', code: tex`\begin{align*}
  f(x) &= 0 \quad \text{if } x < 0 \\
  \intertext{and otherwise}
  f(x) &= x
\end{align*}`, words: 'textrm words mathrm comment', see: ['cases', 'maths-fonts-text'] },
  { id: 'boxed-equation', group: 'Writing formulas', title: 'Box around a result', names: tex`\boxed`, needs: ['amsmath'], maths: true, text: 'Frames the main result.', code: tex`\boxed{x = 42}`, words: 'frame highlight answer', see: ['boxes'] },

  { id: 'fractions', group: 'Building blocks', title: 'Fraction', names: tex`\frac \dfrac \tfrac`, maths: true, text: 'The top comes first, then the bottom. In running text, `a/b` is easier to read. `\\dfrac` and `\\tfrac` from `amsmath` force the large or the small form.', code: tex`\frac{a + b}{2}`, words: 'divide division over numerator denominator half', see: ['slanted-fraction', 'continued-fraction', 'derivatives'] },
  { id: 'slanted-fraction', group: 'Building blocks', title: 'Slanted fraction', names: tex`\sfrac \nicefrac`, needs: ['xfrac'], text: 'A compact ½ in running text.', code: tex`about \sfrac{3}{4} of the time`, words: 'half quarter inline small', see: ['fractions'] },
  { id: 'continued-fraction', group: 'Building blocks', title: 'Continued fraction', names: tex`\cfrac`, needs: ['amsmath'], maths: true, text: 'Keeps every level at full size.', code: tex`1 + \cfrac{1}{2 + \cfrac{1}{2 + \dotsb}}`, words: 'nested', see: ['fractions'] },
  { id: 'powers-and-indices', group: 'Building blocks', title: 'Powers and indices', names: '^ _', maths: true, text: 'Put more than one character in braces: `x^{10}`, not `x^10`.', code: tex`x_1^2 + a_{ij} + e^{-x/2}`, words: 'superscript subscript exponent squared index power raised', see: ['superscript', 'left-indices', 'error-double-superscript'] },
  { id: 'left-indices', group: 'Building blocks', title: 'Indices on the left', names: tex`\prescript`, needs: ['mathtools'], maths: true, text: 'For isotopes and similar notation.', code: tex`\prescript{14}{6}{\mathrm{C}}`, words: 'isotope left superscript before', see: ['powers-and-indices', 'chemistry'] },
  { id: 'roots', group: 'Building blocks', title: 'Root', names: tex`\sqrt`, maths: true, text: 'The number in brackets makes it a cube root, and so on.', code: tex`\sqrt{2} + \sqrt[3]{x + 1}`, words: 'square root radical cube sqrt', see: ['powers-and-indices'] },
  { id: 'sums', group: 'Building blocks', title: 'Sum and product', names: tex`\sum \prod`, maths: true, text: 'Limits stand above and below in a displayed formula and beside the sign in text.', code: tex`\sum_{i=1}^{n} x_i \quad \prod_{k=1}^{n} k`, words: 'sigma total series summation limits', see: ['stacked-limits', 'integrals', 'limits'] },
  { id: 'stacked-limits', group: 'Building blocks', title: 'Two lines under a sum', names: tex`\substack`, needs: ['amsmath'], maths: true, text: 'Lines are separated by `\\\\`.', code: tex`\sum_{\substack{0 < i < n \\ i \text{ odd}}} a_i`, words: 'limits conditions multiple below', see: ['sums'] },
  { id: 'integrals', group: 'Building blocks', title: 'Integral', names: tex`\int \iint \oint`, maths: true, text: 'Put a thin space `\\,` before the differential. `amsmath` adds double and triple integrals, `\\iint` and `\\iiint`.', code: tex`\int_{0}^{\infty} e^{-x^2} \, \mathrm{d}x`, words: 'integrate integration calculus dx area', see: ['derivatives', 'sums'] },
  { id: 'limits', group: 'Building blocks', title: 'Limit', names: tex`\lim`, maths: true, text: 'Use `\\limits` to force the condition under the sign in running text.', code: tex`\lim_{x \to 0} \frac{\sin x}{x} = 1`, words: 'tends approaches infinity', see: ['operators', 'sums'] },
  { id: 'derivatives', group: 'Building blocks', title: 'Derivative', names: tex`\partial \mathrm{d}`, maths: true, text: 'Written as fractions. The `derivative` package has shorter commands for the same thing.', code: tex`\frac{\mathrm{d}y}{\mathrm{d}x} \quad \frac{\partial^2 f}{\partial x \, \partial y} \quad f'(x) \quad \dot{x}`, words: 'differentiate partial calculus prime dash gradient', see: ['derivative-package', 'integrals'] },
  { id: 'derivative-package', group: 'Building blocks', title: 'Short commands for derivatives', names: tex`\odv \pdv`, needs: ['derivative'], maths: true, text: '`\\odv` is an ordinary and `\\pdv` a partial derivative. The order goes in brackets.', code: tex`\odv{y}{x} \quad \odv[order=2]{y}{x} \quad \pdv{f}{x,y}`, words: 'differential physics dv', see: ['derivatives'] },
  { id: 'binomials', group: 'Building blocks', title: 'Binomial coefficient', names: tex`\binom`, needs: ['amsmath'], maths: true, text: 'The number of ways to choose.', code: tex`\binom{n}{k} = \frac{n!}{k!\,(n-k)!}`, words: 'choose combination n over k', see: ['fractions'] },
  { id: 'brackets', group: 'Building blocks', title: 'Brackets that grow', names: tex`\left \right \bigl \bigr`, maths: true, text: 'Every `\\left` needs a `\\right`; a dot, as in `\\right.`, is an invisible one. Fixed sizes from `\\bigl` to `\\Biggl` often look better.', code: tex`\left( \frac{a}{b} \right)^2 + \Bigl[ x + y \Bigr]`, words: 'parentheses braces size big large delimiter bracket', see: ['paired-delimiters', 'error-extra-right'] },
  { id: 'paired-delimiters', group: 'Building blocks', title: 'Commands for |x| and ‖x‖', names: tex`\DeclarePairedDelimiter`, place: 'preamble', needs: ['mathtools'], text: 'Then `\\abs{x}` prints the bars, and `\\abs*{...}` makes them grow with the content.', code: tex`\DeclarePairedDelimiter{\abs}{\lvert}{\rvert}
\DeclarePairedDelimiter{\ceil}{\lceil}{\rceil}`, words: 'absolute value norm floor ceiling modulus', see: ['brackets', 'pkg-mathtools'] },
  { id: 'matrix', group: 'Building blocks', title: 'Matrix', names: 'matrix pmatrix bmatrix vmatrix', needs: ['amsmath'], maths: true, text: '`pmatrix` has round brackets, `bmatrix` square ones, `vmatrix` bars for a determinant, and `matrix` none. More than ten columns need `\\setcounter{MaxMatrixCols}{20}`.', code: tex`\begin{pmatrix}
  a & b \\
  c & d
\end{pmatrix}`, words: 'matrices vector array determinant rows columns', see: ['augmented-matrix', 'small-matrix', 'matrix-dots'] },
  { id: 'matrix-dots', group: 'Building blocks', title: 'Matrix with dots', names: tex`\cdots \vdots \ddots`, needs: ['amsmath'], maths: true, text: 'Three kinds of dots fill the gaps.', code: tex`\begin{bmatrix}
  a_{11} & \cdots & a_{1n} \\
  \vdots & \ddots & \vdots \\
  a_{m1} & \cdots & a_{mn}
\end{bmatrix}`, words: 'general matrix ellipsis vertical diagonal', see: ['matrix', 'maths-dots'] },
  { id: 'augmented-matrix', group: 'Building blocks', title: 'Matrix with a dividing line', names: 'array', maths: true, text: 'An `array` takes column types as a table does, and `|` draws the line.', code: tex`\left[\begin{array}{cc|c}
  1 & 2 & 3 \\
  4 & 5 & 6
\end{array}\right]`, words: 'augmented block vertical bar linear system', see: ['matrix'] },
  { id: 'small-matrix', group: 'Building blocks', title: 'Small matrix in text', names: 'psmallmatrix smallmatrix', needs: ['mathtools'], maths: true, text: 'Fits in a line of text without spreading the lines.', code: tex`\begin{psmallmatrix} a & b \\ c & d \end{psmallmatrix}`, words: 'inline compact', see: ['matrix'] },
  { id: 'cases', group: 'Building blocks', title: 'Cases', names: 'cases', needs: ['amsmath'], maths: true, text: 'A large brace with one line per case.', code: tex`|x| = \begin{cases}
  x  & \text{if } x \geq 0, \\
  -x & \text{otherwise.}
\end{cases}`, words: 'piecewise function if otherwise curly brace conditions', see: ['text-between-equations', 'brackets'] },
  { id: 'operators', group: 'Building blocks', title: 'Named functions', names: tex`\sin \cos \log \ln \exp \max \min \det`, maths: true, text: 'Function names are upright. Without the backslash, `sin` prints as three variables multiplied together.', code: tex`\sin x + \cos x + \log y + \max_{i} a_i + \det A`, words: 'sine cosine logarithm maximum minimum trigonometry', see: ['own-operator'] },
  { id: 'own-operator', group: 'Building blocks', title: 'Your own function name', names: tex`\DeclareMathOperator \operatorname`, place: 'preamble', needs: ['amsmath'], text: 'Gives upright letters and the right space around them. The starred form puts limits below, as for `\\argmin_x`. For a single use, write `\\operatorname{rank}`.', code: tex`\DeclareMathOperator{\rank}{rank}
\DeclareMathOperator*{\argmin}{arg\,min}`, words: 'argmax argmin rank var trace define operator custom', see: ['operators', 'new-command'] },
  { id: 'braces-over-under', group: 'Building blocks', title: 'Brace above or below', names: tex`\underbrace \overbrace`, maths: true, text: 'The note goes in the index.', code: tex`\underbrace{1 + 1 + \dots + 1}_{n \text{ times}} = n`, needs: ['amsmath'], words: 'annotate curly label horizontal', see: ['stack-symbols'] },
  { id: 'stack-symbols', group: 'Building blocks', title: 'One symbol above another', names: tex`\overset \underset \stackrel`, needs: ['amsmath'], maths: true, text: 'Puts a small note over or under a sign and keeps its spacing.', code: tex`a \overset{?}{=} b \quad \underset{x \in A}{\mathrm{sup}}`, words: 'above below on top definition question', see: ['arrows-with-text', 'braces-over-under'] },
  { id: 'arrows-with-text', group: 'Building blocks', title: 'Arrow with text', names: tex`\xrightarrow \xleftarrow`, needs: ['amsmath'], maths: true, text: 'The arrow grows with the text. Brackets put text below.', code: tex`A \xrightarrow{f} B \xleftarrow[g]{h} C`, words: 'label map long arrow over', see: ['commutative-diagram', 'stack-symbols'] },
  { id: 'cancel-terms', group: 'Building blocks', title: 'Cancel terms', names: tex`\cancel \cancelto`, needs: ['cancel'], maths: true, text: 'Draws a diagonal line through a term.', code: tex`\frac{\cancel{x}(x + 1)}{\cancel{x}} = x + 1`, words: 'strike cross out slash simplify', see: ['strikethrough'] },
  { id: 'maths-dots', group: 'Building blocks', title: 'Dots in maths', names: tex`\dots \cdots \ldots \vdots \ddots`, needs: ['amsmath'], maths: true, text: 'With `amsmath`, `\\dots` picks the height from what follows. `\\cdots` is always raised and `\\ldots` always low.', code: tex`x_1, \dots, x_n \quad x_1 + \dots + x_n`, words: 'ellipsis three', see: ['matrix-dots', 'ellipsis'] },
  { id: 'maths-spacing', group: 'Building blocks', title: 'Spaces in maths', names: tex`\, \: \; \! \quad \qquad`, maths: true, text: 'TeX ignores typed spaces in maths. From narrow to wide: `\\,`, `\\:`, `\\;`, `\\quad`, `\\qquad`. `\\!` takes a little away.', code: tex`a \, b \: c \; d \quad e \qquad f \! g`, words: 'gap thin negative space', see: ['horizontal-space', 'thin-space'] },
  { id: 'modulo', group: 'Building blocks', title: 'Modulo', names: tex`\bmod \pmod`, needs: ['amsmath'], maths: true, text: '`\\bmod` is an operation between two numbers and `\\pmod` a remark in brackets.', code: tex`a \equiv b \pmod{n}, \quad 7 \bmod 3 = 1`, words: 'remainder congruent congruence mod', see: ['operators'] },
  { id: 'display-style', group: 'Building blocks', title: 'Large form in running text', names: tex`\displaystyle \limits`, maths: true, text: 'Use it sparingly, since tall formulas push the lines of text apart.', code: tex`\displaystyle \sum_{i=1}^{n} \frac{1}{i}`, words: 'big inline size full', see: ['sums', 'fractions'] },

  { id: 'bold-maths', group: 'Letters', title: 'Bold letters in maths', names: tex`\bm \boldsymbol \mathbf`, needs: ['bm'], maths: true, text: '`\\bm` keeps the slant and works on Greek letters and signs. `\\mathbf` gives upright bold letters.', code: tex`\bm{x} + \bm{\beta} = \mathbf{A}`, words: 'vector matrix strong greek', see: ['vector-notation', 'bold'] },
  { id: 'vector-notation', group: 'Letters', title: 'Vectors', names: tex`\vec \overrightarrow`, maths: true, text: 'An arrow over one letter, or over several with `\\overrightarrow`. Many texts use bold letters instead.', code: tex`\vec{v} = \overrightarrow{AB}, \quad \lvert \vec{v} \rvert`, needs: ['amsmath'], words: 'arrow over letter', see: ['bold-maths', 'symbol-vec'] },
  { id: 'blackboard-bold', group: 'Letters', title: 'Letters for number sets', names: tex`\mathbb`, needs: ['amssymb'], maths: true, text: 'Capital letters with double strokes: ℕ, ℤ, ℚ, ℝ, ℂ.', code: tex`\mathbb{N} \subset \mathbb{Z} \subset \mathbb{Q} \subset \mathbb{R} \subset \mathbb{C}`, words: 'real natural integer rational complex numbers double struck set R N Z Q C blackboard', see: ['maths-fonts'] },
  { id: 'maths-fonts', group: 'Letters', title: 'Other alphabets', names: tex`\mathcal \mathfrak \mathsf \mathtt \mathrm \mathscr`, needs: ['amssymb', 'mathrsfs'], maths: true, text: 'Calligraphic, script, Fraktur, sans-serif, typewriter and upright letters. `\\mathscr` comes from `mathrsfs` and `\\mathfrak` from `amssymb`.', code: tex`\mathcal{L} \; \mathscr{L} \; \mathfrak{g} \; \mathsf{T} \; \mathtt{x} \; \mathrm{const}`, words: 'calligraphic script fraktur gothic curly font laplace lagrangian', see: ['blackboard-bold', 'bold-maths'] },
  { id: 'upright-greek', group: 'Letters', title: 'Upright Greek letters', names: tex`\upmu \uppi`, needs: ['upgreek'], maths: true, text: 'For constants and units that should not be slanted.', code: tex`\uppi \approx 3.14, \quad \upmu`, words: 'pi mu roman', see: ['symbol-pi', 'quantities'] },
  { id: 'maths-fonts-text', group: 'Letters', title: 'Maths that matches a Times text', names: 'mathptmx', place: 'preamble', text: '`mathptmx` sets both text and maths in Times. If `newtxtext` and `newtxmath` are installed (package `texlive-fonts-extra` on Ubuntu), they are a better choice.', code: tex`\usepackage[T1]{fontenc}
\usepackage{mathptmx}`, words: 'font times math change', see: ['document-font', 'unicode-maths'] },
  { id: 'unicode-maths', group: 'Letters', title: 'OpenType maths fonts', names: tex`unicode-math \setmathfont`, place: 'whole file', engine: 'xelatex', text: 'With XeLaTeX or LuaLaTeX, `unicode-math` uses modern maths fonts, and symbols can be typed directly. Load it after the other maths packages.', code: tex`\documentclass{article}
\usepackage{amsmath}
\usepackage{unicode-math}
\setmathfont{latinmodern-math.otf}

\begin{document}
\[ ∀x ∈ ℝ : x² ≥ 0 \]
\end{document}`, words: 'font opentype stix xelatex lualatex', see: ['system-fonts'] },

  { id: 'theorem', group: 'Theorems', title: 'Theorem', names: tex`\newtheorem theorem`, needs: ['amsthm'], preamble: tex`\newtheorem{theorem}{Theorem}`, text: 'Define the environment once in the preamble, then use it. Text in brackets is a name or a source.', code: tex`\begin{theorem}[Pythagoras]
  \label{thm:pythagoras}
  In a right triangle, $a^2 + b^2 = c^2$.
\end{theorem}`, words: 'lemma proposition corollary statement claim', see: ['theorem-numbering', 'theorem-styles', 'proof'] },
  { id: 'theorem-numbering', group: 'Theorems', title: 'Shared theorem numbers', names: tex`\newtheorem[]{}`, place: 'preamble', needs: ['amsthm'], text: 'The last bracket restarts the numbers in every section. The middle bracket makes lemmas share the counter of theorems.', code: tex`\newtheorem{theorem}{Theorem}[section]
\newtheorem{lemma}[theorem]{Lemma}
\newtheorem{corollary}[theorem]{Corollary}
\newtheorem*{remark}{Remark}`, words: 'lemma corollary proposition numbering same counter section', see: ['theorem', 'number-within'] },
  { id: 'theorem-styles', group: 'Theorems', title: 'Definitions, examples and remarks', names: tex`\theoremstyle definition`, needs: ['amsthm'], preamble: tex`\theoremstyle{definition}
\newtheorem{definition}{Definition}`, text: 'The style holds for the environments defined after it. `plain` has italic text, `definition` upright text, and `remark` an italic heading as well.', code: tex`\begin{definition}
  A number is \emph{even} if it is divisible by two.
\end{definition}`, words: 'upright style italic example remark', see: ['theorem'] },
  { id: 'proof', group: 'Theorems', title: 'Proof', names: tex`proof \qedhere`, needs: ['amsthm'], text: 'Ends with a square. If the proof ends in a displayed formula, put `\\qedhere` in it so the square stays on that line.', code: tex`\begin{proof}
  Let $n = 2k$. Then
  \[ n^2 = 4k^2 = 2(2k^2). \qedhere \]
\end{proof}`, words: 'qed square end box demonstration', see: ['theorem'] },
  { id: 'commutative-diagram', group: 'Theorems', title: 'Commutative diagram', names: tex`tikzcd \arrow`, needs: ['tikz-cd'], text: 'Cells are laid out as in a matrix. `r`, `d`, `l` and `u` give the direction of an arrow; `"f"` is its label and `\'` moves the label to the other side.', code: tex`\begin{tikzcd}
  A \arrow[r, "f"] \arrow[d, "g"'] & B \arrow[d, "h"] \\
  C \arrow[r, "k"'] & D
\end{tikzcd}`, words: 'category arrows square diagram', see: ['tikz-basics', 'arrows-with-text'] },
] }

export const units: Topic = { id: 'units', title: 'Numbers, units and chemistry', entries: [
  { id: 'quantities', title: 'Number with a unit', names: tex`\qty \unit`, needs: ['siunitx'], text: 'Sets the right space and an upright unit, and keeps them on one line. `\\unit` prints a unit alone. In older versions of `siunitx` these were called `\\SI` and `\\si`.', code: tex`\qty{9.81}{\metre\per\second\squared}, \qty{25}{\celsius}, \unit{\kilo\gram}`, words: 'si units kg metre meter second degree celsius measurement', see: ['numbers', 'unit-style', 'own-units', 'number-columns'] },
  { id: 'numbers', title: 'Large numbers and uncertainty', names: tex`\num`, needs: ['siunitx'], text: 'Groups digits, and prints powers of ten and uncertainties.', code: tex`\num{1234567.89}, \num{6.022e23}, \num{1.05 +- 0.03}`, words: 'thousands separator scientific notation exponent plus minus digits', see: ['quantities', 'number-format'] },
  { id: 'number-ranges', title: 'Ranges and lists of quantities', names: tex`\qtyrange \numlist \ang`, needs: ['siunitx'], text: 'Prints “to” and “and” for you, and angles with their signs.', code: tex`\qtyrange{10}{20}{\metre}, \numlist{1;2;5}, \ang{45}, \ang{60;30;}`, words: 'from to interval degrees angle minutes', see: ['quantities'] },
  { id: 'number-format', title: 'Decimal comma and rounding', names: tex`\sisetup`, place: 'preamble', needs: ['siunitx'], text: 'Settings for all numbers. Type a point in the source all the same.', code: tex`\sisetup{
  output-decimal-marker = {,},
  group-separator = {\,},
  round-mode = places,
  round-precision = 2,
}`, words: 'comma european locale decimals round digits thousands', see: ['numbers'] },
  { id: 'unit-style', title: 'Units as fractions', names: 'per-mode', needs: ['siunitx'], text: 'The default is a negative power. `symbol` gives a slash and `fraction` a real fraction.', code: tex`\qty[per-mode=symbol]{5}{\metre\per\second} or \qty[per-mode=fraction]{5}{\metre\per\second}`, words: 'per slash m/s', see: ['quantities'] },
  { id: 'own-units', title: 'Your own unit', names: tex`\DeclareSIUnit`, place: 'preamble', needs: ['siunitx'], text: 'After this, `\\qty{3}{\\pixel}` works.', code: tex`\DeclareSIUnit{\pixel}{px}
\DeclareSIUnit{\year}{yr}`, words: 'define custom new unit', see: ['quantities'] },
  { id: 'percent', title: 'Percent and per mille', names: tex`\percent \%`, needs: ['siunitx'], text: 'Plain `\\%` also works. Whether there is a space before it depends on the language.', code: tex`12\,\% or \qty{12}{\percent}`, words: 'percentage sign', see: ['special-characters', 'quantities'] },
  { id: 'chemistry', title: 'Chemical formula', names: tex`\ce`, needs: ['mhchem'], text: 'Type formulas and reactions almost as you say them. Load the package with `version=4`.', code: tex`\ce{H2O}, \ce{SO4^2-}, \ce{2H2 + O2 -> 2H2O}, \ce{^{227}_{90}Th+}`, words: 'reaction molecule compound water isotope mhchem', see: ['chemical-structure', 'superscript'] },
  { id: 'chemical-structure', title: 'Drawing of a molecule', names: tex`\chemfig`, needs: ['chemfig'], text: 'Bonds are `-`, `=` and `~`. Brackets give the direction, where each step is 45 degrees, and `*6(...)` makes a ring of six.', code: tex`\chemfig{H-C(-[2]H)(-[6]H)-O-H} \qquad \chemfig{*6(-=-=-=)}`, words: 'structure bond benzene ring organic', see: ['chemistry'] },
] }
