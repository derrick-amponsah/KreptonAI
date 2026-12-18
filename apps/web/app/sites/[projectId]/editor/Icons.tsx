import type { ReactNode } from "react";

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {children}
    </svg>
  );
}

export const IconUp = () => <Svg><path d="M12 19V5M5 12l7-7 7 7" /></Svg>;
export const IconDown = () => <Svg><path d="M12 5v14M19 12l-7 7-7-7" /></Svg>;
export const IconCopy = () => <Svg><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></Svg>;
export const IconTrash = () => <Svg><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" /></Svg>;
export const IconPlus = () => <Svg><path d="M12 5v14M5 12h14" /></Svg>;
export const IconText = () => <Svg><path d="M5 6V4h14v2M12 4v16M9 20h6" /></Svg>;
export const IconImage = () => <Svg><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></Svg>;
export const IconBag = () => <Svg><path d="M6 7h12l1 13H5L6 7zM9 7a3 3 0 0 1 6 0" /></Svg>;
export const IconButton = () => <Svg><rect x="3" y="8" width="18" height="8" rx="4" /></Svg>;
export const IconUndo = () => <Svg><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></Svg>;
export const IconRedo = () => <Svg><path d="M15 14l5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></Svg>;
export const IconDesktop = () => <Svg><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></Svg>;
export const IconTablet = () => <Svg><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M11 18h2" /></Svg>;
export const IconPhone = () => <Svg><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></Svg>;
export const IconTemplate = () => <Svg><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></Svg>;
