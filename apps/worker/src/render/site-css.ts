// Published-site base styles: phone-first, readable, no horizontal scrolling (PRE-04).
export const SITE_CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#172033;background:#fff}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid #DCE2EC;flex-wrap:wrap}
nav a{margin-left:14px;color:#526078;text-decoration:none}main{max-width:960px;margin:0 auto;padding:0 20px}
section{padding:32px 0;border-bottom:1px solid #EEF0F6}h1{font-size:clamp(28px,6vw,44px);line-height:1.1;margin:0 0 12px}
h2{font-size:22px;margin:0 0 10px}ul{padding-left:18px}em{color:#526078;font-style:normal}
.btn{display:inline-block;background:#4338CA;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;border:0;font:inherit;min-height:44px}
form{display:grid;gap:12px;max-width:520px}label{display:grid;gap:4px;font-weight:600}input,textarea{font:inherit;padding:10px;border:1px solid #CAD1E1;border-radius:8px}
.hp{position:absolute;left:-9999px}.notice{font-size:13px;color:#526078}footer{padding:24px 20px;color:#526078;font-size:14px}`;
