const brace = 'M13 4Q8.4 4 8.4 10V18.500Q8.4 24 2.6 24Q8.4 24 8.4 29.500V38Q8.4 44 13 44'

/** A pine between the braces of a LaTeX command. public/icon.svg is a bolder drawing of it for browser tabs. */
export const Logo = ({ size }: { size: number }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 48 48" fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g fill="none" strokeWidth="2.4"><path d={brace} /><path d={brace} transform="matrix(-1 0 0 1 48 0)" /></g>
    <path strokeWidth=".6" d="M24 8.500 17.800 19.300H20.900L15.400 30.600H22.800V38.500H25.200V30.600H32.600L27.100 19.300H30.200z" />
  </svg>
)
