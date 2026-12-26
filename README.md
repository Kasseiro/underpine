# Underpine

A LaTeX editor for academic writing that runs entirely on your own machine.

Source on one side, the compiled PDF on the other, and good tools for handling
references. There are no accounts and no cloud, and your projects are ordinary
folders on disk.

> **Status:** early. It works, but expect rough edges.

## Install

Get the newest version from the
[releases page](https://github.com/Kasseiro/underpine/releases/latest).

**Ubuntu, Debian and Linux Mint:** download the file ending in `.deb` and install it
from the folder it is in:

```sh
sudo apt install ./underpine_*_amd64.deb
```

This also installs [TeX Live](https://tug.org/texlive/), which makes the PDFs and is a
large download, unless you have it already.

**Windows 10 and 11:** run the file ending in `-setup.exe`. It needs no administrator.
Windows may say that it does not know the publisher, because the installer is not
signed: choose "More info" and then "Run anyway". To make PDFs, also install
[TeX Live for Windows](https://tug.org/texlive/windows.html). The full version takes a
while and has everything the templates need.

**Other kinds of Linux:** unpack the file ending in `.tar.xz` and run `underpine` in it.
Install TeX Live with latexmk and Biber, and bubblewrap for the sandbox, from your
distribution.

**macOS:** there is no download yet, and Underpine has not been tried there. You can
[run it from the code](#development).

## Start and quit

Open Underpine from the menu, or type `underpine` in a terminal on Linux. It opens in
your browser. It keeps running when you close the tab, and the same icon opens it
again. To end it, use the button at the top right of the home page.

Your projects are ordinary folders in `Underpine` in your home folder. To open existing
work, copy its folder there. Removing or updating Underpine leaves them alone.

To update, install the newer version over the old one.

A short tour starts the first time and shows what is where. You can take it again
from the home page or from Settings.

## What it does

**Writing**
- Highlighting, folding, snippets, and completion for commands, labels, files
  and citations
- Two views of the same file: Code shows the LaTeX, and Visual shows the text as
  it reads, with headings, lists, maths, images, tables and citations drawn in
  place. Put the cursor on something to edit its source. Switching never changes
  the file
- Projects with many files, an outline that follows `\input` and `\include`,
  and find and replace across the project
- Changes save as you type. If another program edits the same file, you choose
  which version to keep
- Templates to start from: articles, IEEE papers, theses, reviews, proposals, lab
  reports, essays, problem sets, lecture notes, slides, posters, CVs and letters

**Compiling**
- pdfLaTeX, XeLaTeX and LuaLaTeX, with Biber or BibTeX
- Jump from a source line to the PDF with Ctrl+Alt+J, and back by
  double-clicking the PDF
- Errors and warnings that link to the line they come from
- Compiles as you write, or only when you press Ctrl+S: the Live switch decides
- The last working PDF stays visible while you fix an error
- Pictures as PNG, JPEG or PDF. When you add others in the Files panel they are
  converted once, because LaTeX cannot read them: EPS to PDF (with Ghostscript),
  and SVG, WebP, GIF, BMP and AVIF to PNG

**References**
- Browse, search, add and edit the entries in your `.bib` files. The rest of
  the file stays as you wrote it
- Add a reference from a DOI, arXiv ID, ISBN or pasted BibTeX
- Cite by typing an author, title or key
- See which references are missing, unused or duplicated

**LaTeX guide**
- Commands, symbols, packages, `.bib` entries and common errors, explained and
  searchable without the internet: “bold”, “not equal” and “undefined control
  sequence” all find their page
- Insert an example at the cursor, and add the package it needs in one click
- Errors in the problems list link to the page that explains them

**Customising**
- Light and dark themes, editor colours, fonts, Vim and Emacs keys, snippets
- Your own document templates, next to the built-in ones: put a folder in `~/.config/underpine/templates`

## Working with Claude Code

Underpine has a small [MCP](https://modelcontextprotocol.io) server, so
[Claude Code](https://claude.com/claude-code) can work on your documents with your
own Claude plan. The Claude Code button at the top of a project shows the command
that connects it, which you run once in a terminal, and the one that starts it for
that project. Then keep Underpine open and ask for things such as "shorten the
paragraph I selected" or "fix the errors".

Claude edits your files itself, and you see each change at once. Through Underpine
it can see what you have selected, compile and read the errors, search and check
your references, add one by DOI, arXiv ID or ISBN, and show you a place in the
text and PDF.

Start Claude only in projects from people you trust. A project's folder can hold
settings and instructions for Claude, and what Claude does is not held back by the
sandbox that documents compile in.

What Claude reads is sent to Anthropic. Underpine itself sends nothing, and
nothing is shared unless you connect it.

## Speed

- The PDF appears after the first pass, while later passes settle the references
- In a document split with `\include`, you can compile only the chapter you are
  working on
- With pdfLaTeX, the preamble is saved in compiled form and reused. This happens
  only after a trial in the background has shown that the PDF comes out the same

## Privacy and safety

Underpine only listens on your own computer, asks for the private key, and
refuses requests from other websites. It uses the internet for one thing:
looking up a reference you ask for, at doi.org, arxiv.org or openlibrary.org.

A document from someone else can contain code. On Linux with
[bubblewrap](https://github.com/containers/bubblewrap), documents compile in a
sandbox with no network, no view of your home folder, and no way to change your
files. Without bubblewrap, and always on Windows and macOS, a document can read
any file you can, so only open projects from people you trust.

Some packages, such as `minted`, need to run other programs. You can allow that
for one project in Settings, which also turns the sandbox off for it. Only do so
if you trust every file in the project.

Deleted files go to `.underpine/trash` inside the project.

If Underpine does not start, `underpine.log` in the folder for build files may say why.

## Settings by environment variable

| Variable | Default | Purpose |
| --- | --- | --- |
| `UNDERPINE_PORT` | `4747` | Port to listen on |
| `UNDERPINE_PROJECTS` | `~/Underpine` | Folder that holds the projects |
| `UNDERPINE_CONFIG` | `~/.config/underpine` | Settings and templates |
| `UNDERPINE_CACHE` | `~/.cache/underpine` | Build files |

## Development

You need [Node.js](https://nodejs.org) 24 or newer, [Git](https://git-scm.com), and TeX
Live to make PDFs.

```sh
git clone https://github.com/Kasseiro/underpine.git
cd underpine
npm install
npm start          # builds it and prints a link to open
npm run dev        # http://127.0.0.1:5173, reloads as you edit
npm test           # compile tests are skipped without TeX Live
npm run typecheck
```

The built-in templates are in `templates/`, with their descriptions in
`templates/descriptions.json`. After changing one, run
`node scripts/previews.ts "Lab report"` to renew its picture. This needs
`pdftoppm` from poppler-utils.

The LaTeX guide is plain data in `shared/guide`. To add a page, add an object to one
of its lists; the tests compile every example with only the packages it names.

### Making a release

`npm run package` makes the downloads for the system it runs on, in `release/`. On
Windows it needs [Inno Setup](https://jrsoftware.org/isinfo.php) 6. The downloads
include the Node.js that runs the command.

To publish a version, change it with `npm version`, which also makes a tag, and push
both with `git push --follow-tags`. GitHub then builds the downloads, installs them on
clean machines, tries them, and puts them on the releases page only if all of that works.

## Licence

[MIT](LICENSE)
