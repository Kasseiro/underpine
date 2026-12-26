# Underpine

A LaTeX editor for academic writing that runs entirely on your own machine.

Source on one side, the compiled PDF on the other, and good tools for handling
references. There are no accounts and no cloud, and your projects are ordinary
folders on disk.

> **Status:** early. It works, but expect rough edges.

## Getting started

You need [Node.js](https://nodejs.org) 22.18 or newer, and
[TeX Live](https://tug.org/texlive/) to make PDFs. On Ubuntu or Debian:

```sh
sudo apt install texlive-latex-extra texlive-science texlive-publishers \
  texlive-bibtex-extra texlive-xetex texlive-luatex latexmk biber bubblewrap
```

Then:

```sh
git clone https://github.com/Kasseiro/underpine.git
cd underpine
npm install
npm start
```

Open the link it prints. It holds a private key, and there is a new one each time
you start Underpine. Projects are kept in `~/Underpine`. To open
existing work, copy its folder there.

## What it does

**Writing**
- Highlighting, folding, snippets, and completion for commands, labels, files
  and citations
- Projects with many files, an outline that follows `\input` and `\include`,
  and find and replace across the project
- Changes save as you type. If another program edits the same file, you choose
  which version to keep

**Compiling**
- pdfLaTeX, XeLaTeX and LuaLaTeX, with Biber or BibTeX
- Jump from a source line to the PDF with Ctrl+Alt+J, and back by
  double-clicking the PDF
- Errors and warnings that link to the line they come from
- The last working PDF stays visible while you fix an error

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
- Your own document templates: put a folder in `~/.config/underpine/templates`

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
files. Without bubblewrap, a document can read any file you can, so only
open projects from people you trust.

Some packages, such as `minted`, need to run other programs. You can allow that
for one project in Settings, which also turns the sandbox off for it. Only do so
if you trust every file in the project.

Deleted files go to `.underpine/trash` inside the project.

## Settings by environment variable

| Variable | Default | Purpose |
| --- | --- | --- |
| `UNDERPINE_PORT` | `4747` | Port to listen on |
| `UNDERPINE_PROJECTS` | `~/Underpine` | Folder that holds the projects |
| `UNDERPINE_CONFIG` | `~/.config/underpine` | Settings and templates |
| `UNDERPINE_CACHE` | `~/.cache/underpine` | Build files |

## Development

```sh
npm run dev        # http://localhost:5173, reloads as you edit
npm test           # compile tests are skipped without TeX Live
npm run typecheck
```

The LaTeX guide is plain data in `shared/guide`. To add a page, add an object to one
of its lists; the tests compile every example with only the packages it names.

## Licence

[MIT](LICENSE)
