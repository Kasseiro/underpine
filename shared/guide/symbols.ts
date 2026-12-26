import { tex, type Entry, type Topic } from './entry.ts'

/** Command, character, what it is, then optionally: search words, package, a note. */
type Row = [string, string, string, string?, string?, string?]

const greek: Row[] = [
  [tex`\alpha`, 'α', 'Alpha', 'a angle'], [tex`\beta`, 'β', 'Beta', 'b'], [tex`\gamma`, 'γ', 'Gamma', 'g'], [tex`\delta`, 'δ', 'Delta', 'd'],
  [tex`\epsilon`, 'ϵ', 'Epsilon', 'e'], [tex`\varepsilon`, 'ε', 'Epsilon, rounded form', 'e small', undefined, 'Most people expect this form in analysis.'], [tex`\zeta`, 'ζ', 'Zeta', 'z'], [tex`\eta`, 'η', 'Eta', 'h'],
  [tex`\theta`, 'θ', 'Theta', 'th angle'], [tex`\vartheta`, 'ϑ', 'Theta, curled form', 'th'], [tex`\iota`, 'ι', 'Iota', 'i'], [tex`\kappa`, 'κ', 'Kappa', 'k'],
  [tex`\varkappa`, 'ϰ', 'Kappa, curled form', 'k', 'amssymb'],
  [tex`\lambda`, 'λ', 'Lambda', 'l eigenvalue wavelength'], [tex`\mu`, 'μ', 'Mu', 'm mean micro'], [tex`\nu`, 'ν', 'Nu', 'n frequency'], [tex`\xi`, 'ξ', 'Xi', 'x'],
  [tex`\pi`, 'π', 'Pi', 'p 3.14 circle'], [tex`\varpi`, 'ϖ', 'Pi, curled form', 'p'], [tex`\rho`, 'ρ', 'Rho', 'r density correlation'], [tex`\varrho`, 'ϱ', 'Rho, curled form', 'r'],
  [tex`\sigma`, 'σ', 'Sigma', 's standard deviation'], [tex`\varsigma`, 'ς', 'Sigma at the end of a word', 's final'], [tex`\tau`, 'τ', 'Tau', 't'], [tex`\upsilon`, 'υ', 'Upsilon', 'u'],
  [tex`\phi`, 'ϕ', 'Phi', 'f'], [tex`\varphi`, 'φ', 'Phi, open form', 'f'], [tex`\chi`, 'χ', 'Chi', 'c chi-squared'], [tex`\psi`, 'ψ', 'Psi', 'wave function'], [tex`\omega`, 'ω', 'Omega', 'o w angular'],
  [tex`\Gamma`, 'Γ', 'Capital gamma', 'function'], [tex`\Delta`, 'Δ', 'Capital delta', 'change difference triangle'], [tex`\Theta`, 'Θ', 'Capital theta'], [tex`\Lambda`, 'Λ', 'Capital lambda'],
  [tex`\Xi`, 'Ξ', 'Capital xi'], [tex`\Pi`, 'Π', 'Capital pi'], [tex`\Sigma`, 'Σ', 'Capital sigma', 'covariance'], [tex`\Upsilon`, 'Υ', 'Capital upsilon'],
  [tex`\Phi`, 'Φ', 'Capital phi'], [tex`\Psi`, 'Ψ', 'Capital psi'], [tex`\Omega`, 'Ω', 'Capital omega', 'ohm'], [tex`\digamma`, 'ϝ', 'Digamma', '', 'amssymb'],
]

const relations: Row[] = [
  [tex`\neq`, '≠', 'Not equal', '!= =/= unequal different ne'], [tex`\leq`, '≤', 'Less than or equal', '<= at most le'], [tex`\geq`, '≥', 'Greater than or equal', '>= at least ge'],
  [tex`\leqslant`, '⩽', 'Less than or equal, slanted', '<= at most', 'amssymb'], [tex`\geqslant`, '⩾', 'Greater than or equal, slanted', '>= at least', 'amssymb'],
  [tex`\ll`, '≪', 'Much less than', '<<'], [tex`\gg`, '≫', 'Much greater than', '>>'], [tex`\approx`, '≈', 'Approximately equal', '~= almost about nearly'],
  [tex`\sim`, '∼', 'Similar to, distributed as', '~ tilde has distribution'], [tex`\simeq`, '≃', 'Similar or equal', '~='], [tex`\cong`, '≅', 'Congruent, isomorphic', '~= isomorphism'],
  [tex`\equiv`, '≡', 'Equivalent, identical', '=== identity congruent modulo triple'], [tex`\propto`, '∝', 'Proportional to', 'varies as'], [tex`\doteq`, '≐', 'Equal with a dot', 'approaches'],
  [tex`\triangleq`, '≜', 'Equal by definition, with a triangle', 'defined as', 'amssymb'], [tex`\coloneqq`, '≔', 'Defined as', ':= assign becomes definition', 'mathtools'], [tex`\eqqcolon`, '≕', 'Defines', '=: definition', 'mathtools'],
  [tex`\asymp`, '≍', 'Asymptotically equal', 'order'], [tex`\prec`, '≺', 'Precedes', 'before order'], [tex`\succ`, '≻', 'Succeeds', 'after order preferred positive definite'],
  [tex`\preceq`, '⪯', 'Precedes or equals', 'order semidefinite'], [tex`\succeq`, '⪰', 'Succeeds or equals', 'order positive semidefinite'],
  [tex`\lesssim`, '≲', 'Less than or about equal', '<~', 'amssymb'], [tex`\gtrsim`, '≳', 'Greater than or about equal', '>~', 'amssymb'], [tex`\nless`, '≮', 'Not less than', '!<', 'amssymb'], [tex`\ngtr`, '≯', 'Not greater than', '!>', 'amssymb'],
  [tex`\nleq`, '≰', 'Not less than or equal', '', 'amssymb'], [tex`\ngeq`, '≱', 'Not greater than or equal', '', 'amssymb'],
  [tex`\mid`, '∣', 'Divides, such that', '| given bar conditional vertical', undefined, 'Has the space of a relation, which a plain | does not.'], [tex`\nmid`, '∤', 'Does not divide', '', 'amssymb'],
  [tex`\parallel`, '∥', 'Parallel to', '||'], [tex`\nparallel`, '∦', 'Not parallel to', '', 'amssymb'], [tex`\perp`, '⟂', 'Perpendicular, independent', 'orthogonal right angle'],
  [tex`\models`, '⊧', 'Models', 'satisfies entails'], [tex`\vdash`, '⊢', 'Proves', 'turnstile yields'], [tex`\dashv`, '⊣', 'Turnstile to the left', 'adjoint'], [tex`\vDash`, '⊨', 'Entails', 'double turnstile true', 'amssymb'], [tex`\Vdash`, '⊩', 'Forces', '', 'amssymb'],
  [tex`\bowtie`, '⋈', 'Bow tie, join', 'natural join database'], [tex`\smile`, '⌣', 'Smile'], [tex`\frown`, '⌢', 'Frown'],
]

const operators: Row[] = [
  [tex`\pm`, '±', 'Plus or minus', '+- error uncertainty'], [tex`\mp`, '∓', 'Minus or plus', '-+'], [tex`\times`, '×', 'Times, cross product', 'multiply x multiplication cartesian'],
  [tex`\cdot`, '⋅', 'Dot, times', 'multiply multiplication scalar product centre'], [tex`\div`, '÷', 'Divided by', 'division'], [tex`\ast`, '∗', 'Asterisk', 'star convolution *'],
  [tex`\star`, '⋆', 'Star'], [tex`\circ`, '∘', 'Composed with', 'circle function composition degree'], [tex`\bullet`, '∙', 'Bullet', 'dot'],
  [tex`\oplus`, '⊕', 'Direct sum', 'plus in circle xor'], [tex`\ominus`, '⊖', 'Minus in a circle'], [tex`\otimes`, '⊗', 'Tensor product', 'times in circle kronecker'], [tex`\oslash`, '⊘', 'Slash in a circle'], [tex`\odot`, '⊙', 'Dot in a circle', 'hadamard elementwise sun'],
  [tex`\dagger`, '†', 'Dagger', 'adjoint conjugate transpose'], [tex`\ddagger`, '‡', 'Double dagger'], [tex`\amalg`, '⨿', 'Coproduct, amalgamation'],
  [tex`\wr`, '≀', 'Wreath product'], [tex`\ltimes`, '⋉', 'Semidirect product, left', '', 'amssymb'], [tex`\rtimes`, '⋊', 'Semidirect product, right', '', 'amssymb'],
  [tex`\boxplus`, '⊞', 'Plus in a box', '', 'amssymb'], [tex`\boxtimes`, '⊠', 'Times in a box', '', 'amssymb'], [tex`\triangleleft`, '◁', 'Triangle to the left', 'normal subgroup'], [tex`\triangleright`, '▷', 'Triangle to the right'],
]

const sets: Row[] = [
  [tex`\in`, '∈', 'Is an element of', 'in member belongs set'], [tex`\notin`, '∉', 'Is not an element of', 'not in member'], [tex`\ni`, '∋', 'Contains the element', 'owns'],
  [tex`\subset`, '⊂', 'Subset', 'contained in'], [tex`\supset`, '⊃', 'Superset', 'contains'], [tex`\subseteq`, '⊆', 'Subset or equal', 'contained in'], [tex`\supseteq`, '⊇', 'Superset or equal', 'contains'],
  [tex`\subsetneq`, '⊊', 'Proper subset', 'strict not equal', 'amssymb'], [tex`\supsetneq`, '⊋', 'Proper superset', 'strict', 'amssymb'], [tex`\nsubseteq`, '⊈', 'Not a subset', '', 'amssymb'],
  [tex`\cup`, '∪', 'Union', 'or'], [tex`\cap`, '∩', 'Intersection', 'and'], [tex`\setminus`, '∖', 'Set difference', 'minus without backslash'], [tex`\sqcup`, '⊔', 'Square union', 'disjoint'], [tex`\sqcap`, '⊓', 'Square intersection'], [tex`\uplus`, '⊎', 'Union with plus', 'multiset disjoint'],
  [tex`\sqsubseteq`, '⊑', 'Square subset or equal'], [tex`\emptyset`, '∅', 'Empty set', 'null nothing zero'], [tex`\varnothing`, '∅', 'Empty set, round form', 'null', 'amssymb'], [tex`\complement`, '∁', 'Complement', '', 'amssymb'],
  [tex`\forall`, '∀', 'For all', 'every each any'], [tex`\exists`, '∃', 'There exists', 'some'], [tex`\nexists`, '∄', 'There does not exist', 'none', 'amssymb'],
  [tex`\neg`, '¬', 'Not', 'negation lnot'], [tex`\land`, '∧', 'And', 'wedge conjunction logical'], [tex`\lor`, '∨', 'Or', 'vee disjunction logical'],
  [tex`\top`, '⊤', 'True, top', 'transpose'], [tex`\bot`, '⊥', 'False, bottom', 'contradiction'], [tex`\therefore`, '∴', 'Therefore', 'so', 'amssymb'], [tex`\because`, '∵', 'Because', 'since', 'amssymb'],
]

const arrows: Row[] = [
  [tex`\to`, '→', 'To', '-> rightarrow right arrow'], [tex`\gets`, '←', 'From, assign', '<- leftarrow left arrow'], [tex`\leftrightarrow`, '↔', 'Both ways', '<->'],
  [tex`\Rightarrow`, '⇒', 'Implies, short', '=> double right arrow'], [tex`\Leftarrow`, '⇐', 'Implied by, short', '<= double left arrow'], [tex`\Leftrightarrow`, '⇔', 'Equivalent, short', '<=> double'],
  [tex`\implies`, '⟹', 'Implies', '==> so then', 'amsmath'], [tex`\impliedby`, '⟸', 'Is implied by', '<== if', 'amsmath'], [tex`\iff`, '⟺', 'If and only if', '<==> equivalent'],
  [tex`\mapsto`, '↦', 'Maps to', '|-> function'], [tex`\longmapsto`, '⟼', 'Maps to, long', '|-->'], [tex`\longrightarrow`, '⟶', 'Long right arrow', '-->'], [tex`\longleftarrow`, '⟵', 'Long left arrow', '<--'],
  [tex`\uparrow`, '↑', 'Up'], [tex`\downarrow`, '↓', 'Down'], [tex`\updownarrow`, '↕', 'Up and down'], [tex`\Uparrow`, '⇑', 'Up, double'], [tex`\Downarrow`, '⇓', 'Down, double'],
  [tex`\nearrow`, '↗', 'Up and right', 'diagonal increasing'], [tex`\searrow`, '↘', 'Down and right', 'diagonal decreasing'], [tex`\swarrow`, '↙', 'Down and left', 'diagonal'], [tex`\nwarrow`, '↖', 'Up and left', 'diagonal'],
  [tex`\hookrightarrow`, '↪', 'Hooked right arrow', 'injection embedding inclusion'], [tex`\hookleftarrow`, '↩', 'Hooked left arrow'], [tex`\twoheadrightarrow`, '↠', 'Two-headed right arrow', 'surjection onto', 'amssymb'], [tex`\rightarrowtail`, '↣', 'Right arrow with a tail', 'monomorphism injection', 'amssymb'],
  [tex`\rightharpoonup`, '⇀', 'Half arrow, up', 'weak convergence harpoon'], [tex`\rightharpoondown`, '⇁', 'Half arrow, down', 'harpoon'], [tex`\rightleftharpoons`, '⇌', 'Equilibrium', 'reversible reaction chemistry harpoons'], [tex`\rightleftarrows`, '⇄', 'Right over left', 'exchange', 'amssymb'],
  [tex`\rightsquigarrow`, '⇝', 'Wavy arrow', 'leads to', 'amssymb'], [tex`\nrightarrow`, '↛', 'Right arrow, struck out', 'does not', 'amssymb'], [tex`\nRightarrow`, '⇏', 'Does not imply', '', 'amssymb'], [tex`\circlearrowleft`, '↺', 'Circle arrow, anticlockwise', 'rotate loop', 'amssymb'], [tex`\circlearrowright`, '↻', 'Circle arrow, clockwise', 'rotate loop', 'amssymb'], [tex`\curvearrowright`, '↷', 'Curved arrow', '', 'amssymb'],
]

const large: Row[] = [
  [tex`\sum`, '∑', 'Sum', 'sigma total summation'], [tex`\prod`, '∏', 'Product', 'pi multiply'], [tex`\coprod`, '∐', 'Coproduct', 'disjoint union'],
  [tex`\int`, '∫', 'Integral', 'integrate'], [tex`\iint`, '∬', 'Double integral', 'surface area', 'amsmath'], [tex`\iiint`, '∭', 'Triple integral', 'volume', 'amsmath'], [tex`\oint`, '∮', 'Contour integral', 'closed line circle'],
  [tex`\bigcup`, '⋃', 'Union of many'], [tex`\bigcap`, '⋂', 'Intersection of many'], [tex`\bigsqcup`, '⨆', 'Disjoint union of many'], [tex`\bigoplus`, '⨁', 'Direct sum of many'], [tex`\bigotimes`, '⨂', 'Tensor product of many'], [tex`\bigodot`, '⨀', 'Circled dot of many'],
  [tex`\bigvee`, '⋁', 'Or of many', 'supremum'], [tex`\bigwedge`, '⋀', 'And of many', 'infimum'],
]

const other: Row[] = [
  [tex`\infty`, '∞', 'Infinity', 'infinite endless oo'], [tex`\partial`, '∂', 'Partial derivative', 'del d'], [tex`\nabla`, '∇', 'Nabla, gradient', 'del divergence curl'],
  [tex`\hbar`, 'ℏ', 'Reduced Planck constant', 'h bar quantum'], [tex`\ell`, 'ℓ', 'Script l', 'length litre likelihood'], [tex`\Re`, 'ℜ', 'Real part', 'complex'], [tex`\Im`, 'ℑ', 'Imaginary part', 'complex'],
  [tex`\aleph`, 'ℵ', 'Aleph', 'cardinal infinite'], [tex`\beth`, 'ℶ', 'Beth', 'cardinal', 'amssymb'], [tex`\wp`, '℘', 'Weierstrass p', 'power set'], [tex`\imath`, 'ı', 'i without a dot', 'unit vector', undefined, 'For accents on top of an i, as in \\hat{\\imath}.'], [tex`\jmath`, 'ȷ', 'j without a dot', 'unit vector'],
  [tex`\angle`, '∠', 'Angle'], [tex`\measuredangle`, '∡', 'Measured angle', '', 'amssymb'], [tex`\triangle`, '△', 'Triangle'], [tex`\square`, '□', 'Square', 'box end of proof d alembert', 'amssymb'], [tex`\blacksquare`, '■', 'Filled square', 'qed end of proof', 'amssymb'], [tex`\lozenge`, '◊', 'Lozenge', 'diamond', 'amssymb'],
  [tex`\prime`, '′', 'Prime', 'dash derivative minute feet'], [tex`\dots`, '…', 'Dots', 'ellipsis and so on'], [tex`\cdots`, '⋯', 'Raised dots', 'ellipsis'], [tex`\vdots`, '⋮', 'Vertical dots', 'ellipsis'], [tex`\ddots`, '⋱', 'Diagonal dots', 'ellipsis'],
  [tex`\checkmark`, '✓', 'Tick', 'check yes done', 'amssymb'], [tex`\bigstar`, '★', 'Filled star', '', 'amssymb'], [tex`\clubsuit`, '♣', 'Clubs', 'cards'], [tex`\diamondsuit`, '♢', 'Diamonds', 'cards'], [tex`\heartsuit`, '♡', 'Hearts', 'cards'], [tex`\spadesuit`, '♠', 'Spades', 'cards'],
  [tex`\sharp`, '♯', 'Sharp', 'music'], [tex`\flat`, '♭', 'Flat', 'music'], [tex`\natural`, '♮', 'Natural', 'music'], [tex`\surd`, '√', 'Root sign alone', 'square root'],
]

const delimiters: Row[] = [
  [tex`\langle x, y \rangle`, '⟨⟩', 'Angle brackets', 'inner product bra ket expectation < >'], [tex`\lvert x \rvert`, '|x|', 'Absolute value', 'modulus bars abs', 'amsmath'], [tex`\lVert x \rVert`, '‖x‖', 'Norm', 'double bars length', 'amsmath'],
  [tex`\lfloor x \rfloor`, '⌊⌋', 'Floor', 'round down'], [tex`\lceil x \rceil`, '⌈⌉', 'Ceiling', 'round up'], [tex`\{ x \}`, '{}', 'Curly brackets', 'braces set', undefined, 'Plain braces only group things and are not printed.'],
  [tex`\ulcorner x \urcorner`, '⌜⌝', 'Corner quotes', 'quine', 'amssymb'], [tex`\backslash`, '\\', 'Backslash', 'quotient'],
]

const accents: Row[] = [
  [tex`\hat{x}`, 'x̂', 'Hat', 'estimate circumflex unit vector'], [tex`\widehat{xyz}`, 'x͡y', 'Wide hat', 'estimate angle'], [tex`\bar{x}`, 'x̄', 'Bar', 'mean average conjugate line over'], [tex`\overline{xyz}`, 'x̅y̅', 'Line above', 'overbar conjugate closure segment'], [tex`\underline{x}`, 'x̲', 'Line below'],
  [tex`\tilde{x}`, 'x̃', 'Tilde', 'approximate'], [tex`\widetilde{xyz}`, 'x͠y', 'Wide tilde'], [tex`\vec{x}`, 'x⃗', 'Vector arrow', 'arrow over'], [tex`\dot{x}`, 'ẋ', 'Dot above', 'time derivative velocity newton'], [tex`\ddot{x}`, 'ẍ', 'Two dots above', 'second derivative acceleration'],
  [tex`\check{x}`, 'x̌', 'Check', 'caron hacek'], [tex`\breve{x}`, 'x̆', 'Breve'], [tex`\acute{x}`, 'x́', 'Acute accent'], [tex`\grave{x}`, 'x̀', 'Grave accent'], [tex`\mathring{x}`, 'x̊', 'Ring above', 'interior'],
]

/** Commands that differ only in case get different ids, since ids keep the case. */
const page = (group: string) => ([code, symbol, title, words, pack, note]: Row): Entry => ({
  id: `symbol-${/[a-zA-Z]+|[{}]/.exec(code)![0].replace('{', 'braces')}`, group, title, symbol, code, names: code, maths: true,
  text: note ?? '', words: `${words ?? ''} symbol sign ${group}`, needs: pack ? [pack] : undefined,
})

export const symbols: Topic = { id: 'symbols', title: 'Maths symbols', entries: [
  ...greek.map(page('Greek letters')), ...relations.map(page('Relations')), ...operators.map(page('Operations')), ...sets.map(page('Sets and logic')),
  ...arrows.map(page('Arrows')), ...large.map(page('Large operators')), ...delimiters.map(page('Brackets')), ...accents.map(page('Accents')),
  ...other.map(page('Other symbols')),
] }
