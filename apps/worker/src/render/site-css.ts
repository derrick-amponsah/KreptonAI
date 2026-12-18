// Published-site base styles: phone-first, readable, no horizontal scrolling (PRE-04).
export const SITE_CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#172033;background:#fff}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid #DCE2EC;flex-wrap:wrap}
nav a{margin-left:14px;color:#526078;text-decoration:none}main{max-width:960px;margin:0 auto;padding:0 20px}
section{padding:32px 0;border-bottom:1px solid #EEF0F6}h1{font-size:clamp(28px,6vw,44px);line-height:1.1;margin:0 0 12px}
h2{font-size:22px;margin:0 0 10px}ul{padding-left:18px}em{color:#526078;font-style:normal}
.btn{display:inline-block;background:#4338CA;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;border:0;font:inherit;min-height:44px}
form{display:grid;gap:12px;max-width:520px}label{display:grid;gap:4px;font-weight:600}input,textarea{font:inherit;padding:10px;border:1px solid #CAD1E1;border-radius:8px}
.blk{display:contents}@media(max-width:640px){.hide-p{display:none!important}}@media(min-width:641px) and (max-width:1024px){.hide-t{display:none!important}}@media(min-width:1025px){.hide-d{display:none!important}}.hp{position:absolute;left:-9999px}.notice{font-size:13px;color:#526078}footer{padding:24px 20px;color:#526078;font-size:14px}
.s-img{display:block;max-width:100%;height:auto;border-radius:12px}
section.bg-cream,section.bg-sand,section.bg-plum,section.l-photo{padding:32px 24px;margin:16px 0;border-radius:12px;border-bottom:0}
.bg-cream{background:#FBF6EC}.bg-sand{background:#EFE4D0}
.bg-plum{background:#3B2342;color:#F7EFE0}.bg-plum h1,.bg-plum h2,.bg-plum p,.bg-plum em,.bg-plum li{color:#F7EFE0}
.bg-plum .btn{background:#FBF6EC;color:#3B2342}
.l-split{display:grid;gap:20px;align-items:center}
@media(min-width:720px){.l-split.has-img{grid-template-columns:1fr 1fr}}
.l-centered{text-align:center}.l-centered .s-text{max-width:640px;margin:0 auto}.l-centered .s-img{margin:20px auto 0}
.l-photo{position:relative;overflow:hidden;min-height:360px;display:flex;align-items:center;color:#fff;background:#172033}
.l-photo .s-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:0}
.l-photo::after{content:"";position:absolute;inset:0;background:rgba(23,32,51,.55)}
.l-photo .s-text{position:relative;z-index:1}.l-photo h1,.l-photo h2,.l-photo p,.l-photo em,.l-photo li{color:#fff}
`;
