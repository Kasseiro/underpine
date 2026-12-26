-- Turns Markdown into LaTeX that reads as if a person wrote it, with the preamble of the Article template.
-- Run by server/markdown.ts as a pandoc writer, in a folder with the .bib files and pictures.
-- What could not be carried over is listed in a comment at the top of the result.

local text = pandoc.utils.stringify
local notes, options = {}, nil
local function note(s) s = s:gsub('%s+', ' ') if not notes[s] then notes[s] = true; notes[#notes + 1] = s end end
local function noteAll(s, set)
  local names = {}
  for name in pairs(set) do names[#names + 1] = name end
  table.sort(names)
  if #names > 0 then note(s .. table.concat(names, ', ') .. '.') end
end
local function latex(blocks) return (pandoc.write(pandoc.Pandoc(blocks), 'latex', options):gsub('\\tightlist\n', '')) end
local function raw(s) return pandoc.RawBlock('latex', s) end

local files, keys, bibs = {}, {}, {}
for _, name in ipairs(pandoc.system.list_directory('.')) do
  if not name:lower():match('%.bib$') then
    -- An SVG in the text may be here as a PNG, so the name without its ending counts too.
    files[name:lower()], files[name:gsub('%.%w+$', ''):lower()] = name, name
  else
    bibs[#bibs + 1] = name
    for key in io.open(name):read('a'):gmatch('@%w+%s*[{(]%s*([^,%s]+)') do keys[key] = true end
  end
end
table.sort(bibs)

-- pdfLaTeX has no letters for these, so each one that is used gets a line in the preamble.
local signs = {}
for sign, command in ([[
  α alpha β beta γ gamma δ delta ε varepsilon ϵ epsilon ζ zeta η eta θ theta ι iota κ kappa λ lambda μ mu ν nu ξ xi π pi ρ rho
  σ sigma τ tau υ upsilon φ varphi ϕ phi χ chi ψ psi ω omega Γ Gamma Δ Delta Θ Theta Λ Lambda Ξ Xi Π Pi Σ Sigma Φ Phi Ψ Psi Ω Omega
  ≤ leq ≥ geq ≠ neq ≈ approx ≡ equiv ∼ sim ≪ ll ≫ gg ∝ propto ∞ infty ∂ partial ∇ nabla ∑ sum ∏ prod ∫ int √ surd ∈ in ∉ notin
  ⊂ subset ⊆ subseteq ∪ cup ∩ cap ∅ emptyset ∀ forall ∃ exists ∧ wedge ∨ vee ⊕ oplus ⊗ otimes ∘ circ ⋅ cdot ∗ ast ⋯ cdots ℓ ell ℏ hbar
  ← leftarrow → rightarrow ↔ leftrightarrow ⇒ Rightarrow ⇐ Leftarrow ⇔ Leftrightarrow ↦ mapsto ↑ uparrow ↓ downarrow ✓ checkmark
]]):gmatch('(%S+)%s+(%a+)') do signs[sign] = '\\' .. command end
signs['−'], signs['⁻'], signs['ⁿ'] = '-', '^{-}', '^n'
for n = 0, 9 do signs[utf8.char(0x2080 + n)] = '_' .. n; if n > 3 or n == 0 then signs[utf8.char(0x2070 + n)] = '^' .. n end end

local function preambleFor(all)
  local lines, other, seen, boxes = {}, {}, {}, false
  for _, code in utf8.codes(all, true) do
    local c = utf8.char(code)
    if code > 0x17F and not seen[c] then
      seen[c] = true
      if signs[c] then lines[#lines + 1] = '\\newunicodechar{' .. c .. '}{\\ensuremath{' .. signs[c] .. '}}'
      elseif code >= 0x2500 and code <= 0x259F then boxes = true
      elseif not ('–—‘’‚“”„†‡•…‰‹›€™ȘșȚț'):find(c, 1, true) then other[#other + 1] = c end
    end
  end
  if #other > 0 then
    note('pdfLaTeX cannot show these characters: ' .. table.concat(other, ' ', 1, math.min(#other, 20)) .. (#other > 20 and ' …' or '')
      .. '. Replace them, or choose XeLaTeX in Settings and set a font that has them.')
  end
  table.sort(lines)
  return (boxes and '\\usepackage{pmboxdraw}\n' or '') .. (#lines > 0 and '\\usepackage{newunicodechar}\n' .. table.concat(lines, '\n') .. '\n' or '')
end

local function picture(img)
  local name = img.src:gsub('^.*/', ''):gsub('%%(%x%x)', function(h) return string.char(tonumber(h, 16)) end):gsub('[^%w._\128-\255-]', '-')
  local file = files[name:lower()] or files[name:gsub('%.%w+$', ''):lower()]
  if not file then
    note('The picture ' .. img.src .. ' was not among the files you chose. Its place is marked in the text.')
    return '\\fbox{Missing picture: ' .. latex { pandoc.Plain { pandoc.Str(name) } } .. '}'
  end
  local width = img.attributes.width or ''
  local percent = width:match('^([%d.]+)%%$')
  width = percent and ('%.2g\\linewidth'):format(percent / 100) or width:match('^[%d.]+[cm]m$') or width:match('^[%d.]+in$') or '0.8\\linewidth'
  return '\\includegraphics[width=' .. width .. ']{' .. file .. '}'
end

local function finish(kind, body, caption, id)
  local out = '\\begin{' .. kind .. '}[htbp]\n  \\centering\n'
  local cap = #caption > 0 and '  \\caption{' .. latex(caption):gsub('%s+$', '') .. '}\n' or ''
  if id ~= '' then cap = cap .. '  \\label{' .. id .. '}\n' end
  return raw(out .. (kind == 'table' and cap .. body or body .. cap) .. '\\end{' .. kind .. '}')
end

-- “: Caption {#tbl:x}” and “$$…$$ {#eq:x}” are how pandoc-crossref and Quarto name things.
local function takeLabel(inlines)
  local last = inlines[#inlines]
  local id = last and last.t == 'Str' and last.text:match('^{#([^}%s]+)}$')
  if not id then return '' end
  inlines:remove()
  while #inlines > 0 and (inlines[#inlines].t == 'Space' or inlines[#inlines].t == 'SoftBreak') do inlines:remove() end
  return id
end

local function tableToLatex(t)
  local rows = pandoc.List(t.head.rows)
  local headed = #rows
  for _, b in ipairs(t.bodies) do rows:extend(b.head); rows:extend(b.body) end
  rows:extend(t.foot.rows)
  local lines, columns = {}, ''
  for _, row in ipairs(rows) do
    local cells = {}
    for _, cell in ipairs(row.cells) do
      -- Pandoc's own form is longer, but it can do merged cells, lists in cells, and tables over many pages.
      if cell.row_span > 1 or cell.col_span > 1 or #cell.contents > 1 or #rows > 40 or (cell.contents[1] and not cell.contents[1].content) then return nil end
      cells[#cells + 1] = latex(cell.contents):gsub('%s+$', '')
    end
    lines[#lines + 1] = '    ' .. table.concat(cells, ' & ') .. ' \\\\\n'
    if #lines == headed then lines[#lines] = lines[#lines] .. '    \\midrule\n' end
  end
  for _, spec in ipairs(t.colspecs) do
    local align = ({ AlignRight = 'r', AlignCenter = 'c' })[spec[1]] or 'l'
    columns = columns .. (spec[2] and spec[2] > 0 and ('p{%.2f\\linewidth}'):format(spec[2] * 0.9) or align)
  end
  local id, caption = t.identifier, t.caption.long
  if caption[1] and id == '' then id = takeLabel(caption[1].content) end
  return finish('table', '  \\begin{tabular}{' .. columns .. '}\n    \\toprule\n' .. table.concat(lines) .. '    \\bottomrule\n  \\end{tabular}\n', caption, id)
end

local tags = { sup = pandoc.Superscript, sub = pandoc.Subscript, u = pandoc.Underline, b = pandoc.Strong, strong = pandoc.Strong, i = pandoc.Emph, em = pandoc.Emph }
local linked, unknown = {}, {}
local function isLabel(id) return id:match('^fig[:-]') or id:match('^tbl?[:-]') or id:match('^tab[:-]') or id:match('^eq[:-]') or id:match('^sec[:-]') or id:match('^lst[:-]') end

local first = {
  Inlines = function(list)
    for i = #list, 1, -1 do
      -- <sup>2</sup> arrives as two loose tags with the text between them.
      local wrap = list[i].t == 'RawInline' and tags[list[i].text:match('^<(%a+)>$')]
      local close = wrap and '</' .. list[i].text:sub(2)
      for j = i + 1, wrap and #list or 0 do
        if list[j].t == 'RawInline' and list[j].text == close then
          local inner = pandoc.List()
          for _ = i + 1, j - 1 do inner:insert(list:remove(i + 1)) end
          list:remove(i + 1)
          list[i] = wrap(inner)
          break
        end
      end
    end
    return list
  end,
  Link = function(l) if l.target:match('^#') then linked[l.target:sub(2)] = true end end,
  RawInline = function(r) for id in r.text:gmatch('ref{([^}]+)}') do linked[id] = true end end,
  -- With a name of its own, a figure keeps only the picture and its caption here.
  Figure = function(f)
    local images, others = {}, false
    f:walk { Image = function(i) images[#images + 1] = i end, Table = function() others = true end }
    if #images == 0 or others then return nil end
    local id, body = f.identifier, ''
    for _, i in ipairs(images) do
      if id == '' then id = i.identifier end
      body = body .. '  ' .. picture(i) .. '\n'
    end
    return finish('figure', body, f.caption.long, id)
  end,
}

local main = {
  Table = tableToLatex,
  Image = function(i) return pandoc.RawInline('latex', picture(i)) end,
  Math = function(m)
    if m.mathtype == 'DisplayMath' and m.text:match('^%s*\\begin{%a+%*?}') then
      local name = m.text:match('^%s*\\begin{(%a+)%*?}')
      if ({ align = 1, equation = 1, gather = 1, multline = 1, eqnarray = 1, alignat = 1, flalign = 1 })[name] then return pandoc.RawInline('latex', (m.text:gsub('^%s+', ''):gsub('%s+$', ''))) end
    end
  end,
  Inlines = function(list)
    for i = #list, 1, -1 do
      local name = list[i].t == 'Str' and list[i].text:match('^{#(eq[:-][^}%s]+)}')
      local at = name and (list[i - 1] and list[i - 1].t == 'Math' and i - 1 or list[i - 2] and list[i - 2].t == 'Math' and i - 2)
      if at then
        list[at] = pandoc.RawInline('latex', '\\begin{equation}\n  \\label{' .. name .. '}\n  ' .. list[at].text:gsub('^%s+', ''):gsub('%s+$', '') .. '\n\\end{equation}')
        list[i] = pandoc.Str((list[i].text:gsub('^{#[^}]+}', '')))
        if at == i - 2 then list:remove(i - 1) end
      end
    end
    return list
  end,
  Cite = function(c)
    local ids = {}
    for _, one in ipairs(c.citations) do
      if keys[one.id] or not isLabel(one.id) then
        if not keys[one.id] then unknown[one.id] = true end
      else ids[#ids + 1] = '\\ref{' .. one.id .. '}' end
    end
    -- “@fig:x” gives “Figure 1”, as in the tools that this way of writing comes from.
    if #ids > 0 and #ids == #c.citations then
      local id, words = c.citations[1].id, { fig = 'Figure~', tbl = 'Table~', tab = 'Table~', eq = 'Equation~', sec = 'Section~', lst = 'Listing~' }
      return pandoc.RawInline('latex', words[id:match('^%a+')] .. table.concat(ids, ', '))
    end
  end,
  Div = function(d)
    for _, class in ipairs(d.classes) do note('A block marked with ::: became ordinary text: ' .. class .. '.') end
    for k, v in pairs(d.attributes) do if k ~= 'align' then note('Left out from a block marked with ::: is ' .. k .. ': ' .. v) end end
  end,
  Header = function(h) if not linked[h.identifier] and not isLabel(h.identifier) then h.identifier = '' end return h end,
  OrderedList = function(l) if l.style == 'Decimal' and l.delimiter == 'Period' then l.style, l.delimiter = 'DefaultStyle', 'DefaultDelim' end return l end,
  RawInline = function(r)
    if r.format:match('^html') then
      if r.text:match('^<br') then return pandoc.LineBreak() end
      local src = r.text:match('^<img[^>]- src="([^"]+)"')
      if src then return pandoc.RawInline('latex', picture(pandoc.Image('', src))) end
      if not r.text:match('^<!%-%-') and not r.text:match('^</') then note('HTML was left out, and only the text in it was kept: ' .. r.text:match('^<?%w*') .. '>') end
    elseif r.format ~= 'latex' and r.format ~= 'tex' then note('A part written only for ' .. r.format .. ' was left out.') end
  end,
}
main.RawBlock = function(r)
  local inline = main.RawInline(r)
  return inline and pandoc.Para { inline }
end

local function people(meta)
  local list = meta.author or meta.authors or {}
  if pandoc.utils.type(list) ~= 'List' then list = { list } end
  local names, lost = {}, {}
  for _, a in ipairs(list) do
    if pandoc.utils.type(a) == 'table' then
      for k in pairs(a) do if type(k) == 'string' and not ({ name = 1, given = 1, family = 1, ['given-names'] = 1, surname = 1 })[k] then lost[k] = true end end
      a = a.name or text(a['given-names'] or a.given or '') .. ' ' .. text(a.surname or a.family or '')
    end
    names[#names + 1] = latex { pandoc.Plain(pandoc.Inlines(pandoc.utils.type(a) == 'Inlines' and a or text(a))) }
  end
  noteAll('Only the names of the authors were kept. Left out: ', lost)
  return table.concat(names, ' \\and ')
end

function Writer(doc, opts)
  options = opts
  options.cite_method, options.wrap_text = 'biblatex', 'none'
  local meta, blocks = doc.meta, doc.blocks

  -- A single top heading is the title. LaTeX sections then start one level higher.
  local levels = {}
  for _, b in ipairs(blocks) do if b.t == 'Header' then levels[b.level] = (levels[b.level] or 0) + 1 end end
  if not meta.title and levels[1] == 1 and blocks[1].t == 'Header' and blocks[1].level == 1 then
    meta.title = blocks[1].content
    blocks:remove(1); levels[1] = nil
  end
  local top, numbered, headings = 9, 0, 0
  for level in pairs(levels) do top = math.min(top, level) end
  for _, b in ipairs(blocks) do
    if b.t == 'Header' then
      b.level = b.level - top + 1
      if b.level == 1 then headings = headings + 1; if text(b):match('^%d+[.)%s]') then numbered = numbered + 1 end end
    end
  end
  -- The list of references goes where “# References” is, and brings its own heading.
  local placed = false
  for i = #blocks, 1, -1 do
    local b, after = blocks[i], blocks[i + 1]
    local refs = after and after.t == 'Div' and after.identifier == 'refs'
    if b.t == 'Header' and (refs or not after) and ({ references = 1, bibliography = 1 })[text(b):lower()] and #bibs > 0 then
      if refs then blocks:remove(i + 1) end
      blocks[i], placed = raw('\\printbibliography'), true
      break
    end
  end

  local body = latex(pandoc.Pandoc(blocks):walk(first):walk(main).blocks)
  -- Pandoc before 3.2 wraps headings that are linked to.
  body = body:gsub('\\hypertarget{[^}]*}{%%\n(\\%a+%*?{.-}\\label{[^}]*})}', '%1'):gsub('\\protect\\hyperlink{([^}]*)}', '\\hyperref[%1]')
  noteAll('These are cited, but are not in a .bib file you chose: ', unknown)
  local field = function(v) return latex(pandoc.utils.type(v) == 'Blocks' and v or { pandoc.Plain(pandoc.utils.type(v) == 'Inlines' and v or text(v)) }) end
  local head = not (meta.title or meta.author or meta.authors) and '' or '\\title{' .. (meta.title and field(meta.title) or '') .. (meta.subtitle and ': ' .. field(meta.subtitle) or '') .. '}\n\\author{' .. people(meta) .. '}\n\\date{' .. (meta.date and field(meta.date) or '') .. '}\n'
  local start = (head ~= '' and '\\maketitle\n\n' or '') .. (meta.abstract and '\\begin{abstract}\n' .. field(meta.abstract) .. '\n\\end{abstract}\n\n' or '')
  local lost = {}
  for k in pairs(meta) do
    if not ({ title = 1, subtitle = 1, author = 1, authors = 1, date = 1, abstract = 1, bibliography = 1 })[k] then lost[k] = true end
  end
  noteAll('Left out from the top of the file: ', lost)
  local cites = body:match('\\%a*cite%a*[%[{]')
  local all = body .. head .. start
  for _, b in ipairs(bibs) do all = all .. io.open(b):read('a') end

  local uses = function(pattern, line) return body:match(pattern) and line .. '\n' or '' end
  local preamble = '\\documentclass[11pt,a4paper]{article}\n\n\\usepackage[T1]{fontenc}\n\\usepackage{lmodern}\n\\usepackage[margin=2.5cm]{geometry}\n\\usepackage{amsmath,amssymb}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n'
    .. uses('\\begin{longtable}', '\\usepackage{longtable,array,calc,multirow}\n\\newcommand{\\real}[1]{#1}\n\\newcounter{none}')
    .. '\\usepackage[tableposition=top]{caption}\n'
    .. ((body:match('\\st{') or body:match('\\hl{') or body:match('\\ul{')) and '\\usepackage{xcolor,soul}\n' or '') .. preambleFor(all)
    .. ((cites or #bibs > 0) and '\\usepackage{csquotes}\n\\usepackage[backend=biber,style=authoryear]{biblatex}\n' or '')
    .. '\\usepackage[hidelinks]{hyperref}\n\n'
  for _, b in ipairs(bibs) do preamble = preamble .. '\\addbibresource{' .. b .. '}\n' end
  if #bibs > 0 then preamble = preamble .. '\n' end
  if numbered > 0 and numbered * 2 >= headings then
    preamble = preamble .. '\\setcounter{secnumdepth}{0}\n'
    note('The headings have numbers typed in them, so LaTeX does not add its own. To change this, remove the numbers and the line with secnumdepth.')
  end
  table.sort(notes)
  local top_notes = #notes > 0 and '% Please check, because the import could not carry these over:\n% - ' .. table.concat(notes, '\n% - ') .. '\n\n' or ''
  return top_notes .. preamble .. head .. '\n\\begin{document}\n\n' .. start .. body .. ((cites or #bibs > 0) and not placed and '\n\n\\printbibliography\n' or '\n') .. '\n\\end{document}\n'
end
