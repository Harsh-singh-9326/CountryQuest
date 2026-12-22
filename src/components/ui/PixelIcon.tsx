// Original small sprites, drawn in a 16-unit grid.
const sprites = {
  swords: (
    <>
      <path fill="#eaffff" d="M1 1h3l9 9-3 3-9-9z" />
      <path fill="#80b4ef" d="M1 1l11 11-2 1-9-9z" />
      <path fill="#f4fcff" d="M15 1h-3L3 10l3 3 9-9z" />
      <path fill="#8bbaef" d="M15 1L4 12l2 1 9-9z" />
      <path fill="#ffa834" d="M1 13l3-3 2 2-3 3H1zm14 0-3-3-2 2 3 3h2z" />
      <path stroke="#fff36c" strokeWidth="2" d="M2 9l5 5m2 0 5-5" />
    </>
  ),
  bot: (
    <>
      <path fill="#eefaff" d="M7 3h2v3H7zM1 8h14v4H1zM4 5h8v1h1v7h-1v1H4v-1H3V6h1z" />
      <path fill="#a6bef6" d="M4 12h8v2H4z" />
      <path fill="#192553" d="M4 8h8v4H4z" />
      <path fill="#56fff3" d="M5 9h2v2H5zm4 0h2v2H9z" />
      <path fill="#ff7583" d="M6.5 1h3v3h-3z" />
    </>
  ),
  daily: (
    <>
      <path fill="#fffade" d="M2 4h12v10H2z" />
      <path fill="#ff565b" d="M2 3h12v4H2z" />
      <path fill="white" d="M4 1h2v4H4zm6 0h2v4h-2z" />
      <path stroke="#5339aa" fill="none" strokeWidth="1.6" d="M5 10l2 2 4-4" />
    </>
  ),
  trophy: (
    <>
      <path fill="none" stroke="#ffac25" strokeWidth="2" d="M4 4H1v3l3 2h8l3-2V4h-3" />
      <path fill="#ffd43d" d="M3 2h10v5h-1v2h-2v1H9v3h3v2H4v-2h3v-3H6V9H4V7H3z" />
      <path fill="#ff941a" d="M10 3h2v5h-2v1H8V8h2zM4 14h8v1H4z" />
      <path fill="#fff9ad" d="M4 3h2v4H4z" />
    </>
  ),
  person: (
    <>
      <path fill="#fff" d="M6 2h4v1h1v4h-1v1H6V7H5V3h1zM5 10h6v1h2v3H3v-3h2z" />
    </>
  ),
};
export function PixelIcon({ name }: { name: keyof typeof sprites }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="pixel-icon" shapeRendering="crispEdges">
      {sprites[name]}
    </svg>
  );
}
