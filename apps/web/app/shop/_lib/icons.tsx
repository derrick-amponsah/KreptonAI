// Small stroke icons for the shopper screens (same 1.6 stroke style as /public/auth icons).
type P = { size?: number; color?: string };
const base = (size: number) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true as const, focusable: false as const });

export const IconBack = ({ size = 20, color = "currentColor" }: P) => (
  <svg {...base(size)}><path d="M15 5l-7 7 7 7" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const IconLock = ({ size = 16, color = "currentColor" }: P) => (
  <svg {...base(size)}><rect x="5" y="11" width="14" height="10" rx="2" stroke={color} strokeWidth="1.8" /><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const IconCheck = ({ size = 20, color = "currentColor" }: P) => (
  <svg {...base(size)}><path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const IconPhone = ({ size = 28, color = "currentColor" }: P) => (
  <svg {...base(size)}><rect x="7" y="2.5" width="10" height="19" rx="2.5" stroke={color} strokeWidth="1.8" /><path d="M11 18.5h2" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const IconAlert = ({ size = 28, color = "currentColor" }: P) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" /><path d="M12 7.5v5.5M12 16.2v.3" stroke={color} strokeWidth="2" strokeLinecap="round" /></svg>
);
export const IconBag = ({ size = 20, color = "currentColor" }: P) => (
  <svg {...base(size)}><path d="M5 8h14l-1 12H6L5 8z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" /><path d="M9 8V6a3 3 0 0 1 6 0v2" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const IconChat = ({ size = 18, color = "currentColor" }: P) => (
  <svg {...base(size)}><path d="M4 19.5l1.3-3.6A8 8 0 1 1 8.4 19L4 19.5z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" /></svg>
);
export const IconMinus = ({ size = 16, color = "currentColor" }: P) => (
  <svg {...base(size)}><path d="M6 12h12" stroke={color} strokeWidth="2" strokeLinecap="round" /></svg>
);
export const IconPlus = ({ size = 16, color = "currentColor" }: P) => (
  <svg {...base(size)}><path d="M12 6v12M6 12h12" stroke={color} strokeWidth="2" strokeLinecap="round" /></svg>
);
