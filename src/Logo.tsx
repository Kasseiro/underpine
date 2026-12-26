const brace = 'M9.5 4Q4.9 4 4.9 10V18.500Q4.9 24 -0.9 24Q4.9 24 4.9 29.500V38Q4.9 44 9.5 44'

/** A pine between the braces of a LaTeX command. public/icon.svg is the same drawing for browser tabs. */
export const Logo = ({ height }: { height: number }) => (
  <svg className="logo" height={height} viewBox="-2.5 2 53 44" fill="#2c6e49" stroke="#2c6e49" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g fill="none" strokeWidth="2.4"><path d={brace} /><path d={brace} transform="matrix(-1 0 0 1 48 0)" /></g>
    <path strokeWidth=".6" d="M24 9L17.8 19.8L20.9 19.8L15.4 31.1L22.8 31.1L22.8 39L25.2 39L25.2 31.1L32.6 31.1L27.1 19.8L30.2 19.8z" />
  </svg>
)
