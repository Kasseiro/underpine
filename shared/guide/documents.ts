import { tex, withChapters, type Topic } from './entry.ts'

export const long: Topic = { id: 'long-documents', title: 'Long documents', entries: [
  { id: 'include-files', title: 'Split a document into files', names: tex`\include \input`, place: 'elsewhere', text: '`\\include` is for whole chapters: it starts a new page and lets you compile one chapter at a time. `\\input` simply reads a file, as if its text stood there. The files hold only their own text, with no `\\documentclass`. Leave out the ending `.tex`.', code: tex`\include{chapters/introduction}
\include{chapters/method}
\input{tables/results}`, words: 'multiple files chapters separate subfile parts thesis', see: ['include-only', 'subfiles', 'error-file-not-found'], untested: 'It needs files of yours.' },
  { id: 'include-only', title: 'Compile only one chapter', names: tex`\includeonly`, place: 'preamble', text: 'Page numbers and references to the other chapters stay as they were. Underpine can do this for you: tick “This chapter only” above the PDF.', code: tex`\includeonly{chapters/method}`, words: 'faster speed partial chapter only', see: ['include-files'] },
  { id: 'subfiles', title: 'Chapters that also compile alone', names: tex`\subfile \documentclass[]{subfiles}`, place: 'elsewhere', text: 'The main file loads `subfiles` and reads chapters with `\\subfile{chapters/method}`. Each chapter names the main file and so uses its preamble.', code: tex`\documentclass[../main]{subfiles}

\begin{document}
\chapter{Method}
Text of the chapter.
\end{document}`, words: 'standalone chapter separate', see: ['include-files'], untested: 'It needs a main file of its own.' },
  { id: 'front-matter', title: 'Front, main and back matter', names: tex`\frontmatter \mainmatter \backmatter`, classes: ['book', 'scrbook', 'memoir'], text: 'In a book, the front has roman page numbers and unnumbered chapters, and the main part starts again from page 1.', code: tex`\frontmatter
\tableofcontents
\chapter{Preface}

\mainmatter
\chapter{Introduction}

\backmatter
\chapter{Afterword}`, words: 'roman numerals preface book page numbering', see: ['page-numbers', 'chapters'] },
  { id: 'glossary', title: 'Glossary', names: tex`glossaries \gls \newglossaryentry`, needs: ['glossaries'], preamble: tex`\makenoidxglossaries
\newglossaryentry{latex}{name={LaTeX}, description={a system for typesetting documents}}`, text: 'Define terms in the preamble, use them with `\\gls`, and print the list. The `noidx` commands used here need no outside program, so they work in Underpine; the plain `\\makeglossaries` needs one that is not run.', code: tex`We write this in \gls{latex}.

\printnoidxglossaries`, words: 'terms definitions dictionary list of symbols nomenclature', see: ['acronyms', 'description-list'] },
  { id: 'acronyms', title: 'Abbreviations', names: tex`\newacronym \gls \acrshort`, needs: ['glossaries'], preamble: tex`\makenoidxglossaries
\newacronym{who}{WHO}{World Health Organization}`, text: '`\\gls` writes the full name the first time and the short form after that. `\\glspl` is the plural.', code: tex`The \gls{who} met. Later the \gls{who} met again.

\printnoidxglossary[type=\acronymtype]`, words: 'acronym abbreviation list short form first use', see: ['glossary'] },
  { id: 'index', title: 'Index', names: tex`\index \printindex \makeindex`, needs: ['makeidx'], preamble: tex`\makeindex`, text: 'Mark words where they matter. `!` makes a second level, and `@` separates how to sort a word from how to print it.', code: tex`Typesetting\index{typesetting} with TeX\index{typesetting!TeX}.

\printindex`, words: 'keyword register subject index back of book', see: ['glossary', 'table-of-contents'] },
  { id: 'chapter-contents', title: 'Contents of each chapter', names: tex`\minitoc \startcontents`, needs: ['titletoc'], text: 'A short table of contents for one part of the document.', code: tex`\section{A long section}
\startcontents[sections]
\printcontents[sections]{}{2}{}
\subsection{First part}
\subsection{Second part}`, words: 'local mini toc partial', see: ['table-of-contents'] },
  { id: 'dedication', title: 'Dedication page', names: tex`\vspace* \thispagestyle`, text: 'A page with a few centred words and no number.', code: tex`\clearpage
\thispagestyle{empty}
\vspace*{\stretch{1}}
\begin{center}
  \itshape For everyone who reads footnotes
\end{center}
\vspace{\stretch{2}}
\clearpage`, words: 'acknowledgement dedicate thanks', see: ['title-page', 'vertical-space'] },
  { id: 'dummy-text', title: 'Text to try out a layout', names: tex`\lipsum \blindtext`, needs: ['lipsum'], text: 'Prints paragraphs of meaningless Latin.', code: tex`\lipsum[1-2]`, words: 'lorem ipsum placeholder filler sample', see: ['figure'] },
  { id: 'standalone', title: 'A picture as its own PDF', names: 'standalone', place: 'whole file', text: 'The page is cut to the size of the drawing. The PDF can then be used with `\\includegraphics`, which saves compiling the drawing every time.', code: tex`\documentclass[tikz, border=2mm]{standalone}

\begin{document}
\begin{tikzpicture}
  \draw (0,0) circle (1);
\end{tikzpicture}
\end{document}`, words: 'crop single figure export tikz speed', see: ['tikz-basics', 'figure'] },
  { id: 'chapter-heading-style', title: 'Chapter headings without the word “Chapter”', names: tex`\titleformat{\chapter}`, place: 'preamble', needs: ['titlesec'], classes: withChapters.filter(c => !/^scr/.test(c)), text: 'Puts the number and the title on one line, instead of “Chapter 1” above it.', code: tex`\titleformat{\chapter}{\huge\bfseries}{\thechapter}{1em}{}
\titlespacing*{\chapter}{0pt}{0pt}{24pt}`, words: 'chapter title remove word chapter format', see: ['heading-style', 'chapters'] },
] }

const beamer = ['beamer']
export const slides: Topic = { id: 'slides', title: 'Presentations', entries: [
  { id: 'beamer-start', title: 'Slides: a presentation', names: 'beamer', place: 'whole file', text: 'Each `frame` is a slide. `aspectratio=169` makes wide slides; leave it out for 4:3.', code: tex`\documentclass[aspectratio=169]{beamer}
\title{Title of the talk}
\author{Your Name}
\date{\today}

\begin{document}
\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{The question}
  One idea per slide.
\end{frame}
\end{document}`, words: 'slides powerpoint slideshow talk lecture', see: ['frame', 'beamer-theme', 'beamer-overlays'] },
  { id: 'frame', title: 'Slide', names: 'frame', classes: beamer, text: 'The title comes in braces. The `[t]` option puts the content at the top, and `[plain]` removes headers and footers.', code: tex`\begin{frame}{Title of the slide}
  \begin{itemize}
    \item First point
    \item Second point
  \end{itemize}
\end{frame}`, words: 'slide page', see: ['beamer-overlays', 'beamer-code', 'beamer-columns'] },
  { id: 'beamer-theme', title: 'Theme', names: tex`\usetheme \usecolortheme`, place: 'whole file', text: 'Themes include `default`, `Madrid`, `Boadilla`, `Berlin` and `metropolis`. Colour themes include `dove`, `seahorse` and `beaver`. The second line hides the small navigation icons.', code: tex`\documentclass{beamer}
\usetheme{Madrid}
\usecolortheme{dove}
\setbeamertemplate{navigation symbols}{}

\begin{document}
\begin{frame}{A slide}
  With another look.
\end{frame}
\end{document}`, words: 'design colour style navigation symbols metropolis look', see: ['beamer-start', 'beamer-numbers'] },
  { id: 'beamer-overlays', title: 'Show points one by one', names: tex`\pause \only \onslide <1->`, classes: beamer, text: 'Numbers in angle brackets say on which steps something shows: `<2->` from the second on, `<1,3>` on the first and third. `[<+->]` does it for a whole list.', code: tex`\begin{frame}{Step by step}
  \begin{itemize}[<+->]
    \item First
    \item Then this
  \end{itemize}
  \only<3>{Only on the third step.}
\end{frame}`, words: 'animation reveal overlay uncover step build', see: ['frame', 'beamer-handout'] },
  { id: 'beamer-columns', title: 'Two columns on a slide', names: 'columns column', classes: beamer, text: '`[T]` lines the columns up at the top.', code: tex`\begin{frame}{Text and picture}
  \begin{columns}[T]
    \begin{column}{0.5\textwidth}
      Text on the left.
    \end{column}
    \begin{column}{0.45\textwidth}
      \includegraphics[width=\linewidth]{example-image}
    \end{column}
  \end{columns}
\end{frame}`, words: 'side by side split layout image', see: ['frame'] },
  { id: 'beamer-blocks', title: 'Highlighted blocks', names: 'block alertblock exampleblock', classes: beamer, text: 'Three kinds of titled block. `\\alert` stresses a few words.', code: tex`\begin{frame}{Blocks}
  \begin{block}{Remember}
    The \alert{main} point.
  \end{block}
  \begin{alertblock}{Careful}
    A common mistake.
  \end{alertblock}
\end{frame}`, words: 'box callout alert theorem', see: ['frame', 'coloured-box'] },
  { id: 'beamer-code', title: 'Code on a slide', names: '[fragile]', classes: beamer, needs: ['listings'], text: 'A frame with code or `\\verb` needs the `fragile` option, or it does not compile. Put `\\end{frame}` on a line of its own.', code: tex`\begin{frame}[fragile]{Some code}
  \begin{lstlisting}[language=Python]
print("Hello")
  \end{lstlisting}
\end{frame}`, words: 'verbatim listing fragile', see: ['code-listing', 'frame'] },
  { id: 'beamer-notes', title: 'Speaker notes', names: tex`\note`, classes: beamer, text: 'Hidden unless you ask for them in the preamble with `\\setbeameroption{show notes}`.', code: tex`\begin{frame}{A slide}
  What the audience sees.
  \note{What I want to say.}
\end{frame}`, words: 'presenter comments script', see: ['beamer-handout'] },
  { id: 'beamer-handout', title: 'Handout without steps', names: 'handout', place: 'whole file', text: 'The `handout` option prints each slide once, with everything on it.', code: tex`\documentclass[handout]{beamer}

\begin{document}
\begin{frame}{One page only}
  First \pause and then.
\end{frame}
\end{document}`, words: 'print pdf overlays off', see: ['beamer-overlays'] },
  { id: 'beamer-numbers', title: 'Slide numbers', names: tex`\insertframenumber`, place: 'preamble', classes: beamer, text: 'Adds the number to the foot of every slide.', code: tex`\setbeamertemplate{footline}[frame number]`, words: 'page number total footer', see: ['beamer-theme'] },
  { id: 'beamer-sections', title: 'Overview at the start of each section', names: tex`\AtBeginSection \tableofcontents[currentsection]`, place: 'preamble', classes: beamer, text: 'Shows the outline with the current section stressed.', code: tex`\AtBeginSection{%
  \begin{frame}{Outline}
    \tableofcontents[currentsection]
  \end{frame}}`, words: 'outline agenda table of contents', see: ['frame', 'table-of-contents'] },
  { id: 'poster', title: 'Conference poster', names: 'tikzposter', place: 'whole file', text: 'A large sheet with blocks in columns.', code: tex`\documentclass[a0paper, portrait]{tikzposter}
\title{Title of the poster}
\author{Your Name}
\institute{University}

\begin{document}
\maketitle
\begin{columns}
  \column{0.5}
  \block{Question}{What did we want to know?}
  \column{0.5}
  \block{Result}{What did we find?}
\end{columns}
\end{document}`, words: 'a0 a1 academic poster', see: ['beamer-start'] },
] }
