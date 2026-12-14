// EMIS chatbot widget styles — themed with the site's semantic design tokens.
export const chatWidgetStyles = `
.emis-chat-root{position:fixed;right:1.25rem;bottom:1.25rem;z-index:9998;display:flex;align-items:flex-end;justify-content:flex-end}
body:has([role="dialog"][aria-modal="true"]) .emis-chat-root{display:none}
@media(max-width:767px){.emis-chat-root{right:.75rem;bottom:.75rem}}

.emis-chat-launcher{width:56px;height:56px;border-radius:50%;background:var(--color-primary);color:var(--color-primary-foreground);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px -6px color-mix(in oklab,var(--color-primary) 55%,transparent);cursor:pointer;border:none;transition:transform .15s ease}
.emis-chat-launcher:hover{transform:scale(1.06)}
.emis-chat-launcher svg{width:24px;height:24px}

.emis-chat-panel{position:fixed;right:1.25rem;bottom:1.25rem;z-index:9999;width:min(360px,calc(100vw - 2rem));height:min(520px,calc(100dvh - 6rem));background:var(--color-card);border:1px solid var(--color-border);border-radius:16px;box-shadow:0 20px 50px -12px rgba(0,0,0,.35);display:flex;flex-direction:column;overflow:hidden;font-family:'Mulish',sans-serif}
@media(max-width:767px){.emis-chat-panel{right:.75rem;bottom:.75rem;width:calc(100vw - 1.5rem);height:min(520px,calc(100dvh - 5rem))}}

.emis-chat-header{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.7rem .85rem;background:var(--color-primary);color:var(--color-primary-foreground)}
.emis-chat-header-info{display:flex;align-items:center;gap:.55rem;min-width:0}
.emis-chat-avatar{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in oklab,currentColor 20%,transparent);flex-shrink:0}
.emis-chat-avatar svg{width:17px;height:17px}
.emis-chat-title{margin:0;font-weight:800;font-size:.92rem;line-height:1.2}
.emis-chat-sub{margin:.1rem 0 0;font-size:.7rem;opacity:.85;line-height:1.2}
.emis-chat-head-actions{display:flex;align-items:center;gap:.1rem;flex-shrink:0}
.emis-chat-icon-btn{width:30px;height:30px;border-radius:50%;border:none;background:transparent;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.85;padding:0}
.emis-chat-icon-btn:hover{background:color-mix(in oklab,currentColor 18%,transparent);opacity:1}
.emis-chat-icon-btn svg{width:16px;height:16px}

.emis-chat-thread{flex:1;min-height:0;overflow-y:auto;padding:.75rem;display:flex;flex-direction:column;gap:.5rem;background:var(--color-background)}
.emis-chat-msg{display:flex;max-width:85%}
.emis-chat-msg.out{align-self:flex-end;justify-content:flex-end}
.emis-chat-msg.in{align-self:flex-start}
.emis-chat-bubble{padding:.55rem .75rem;border-radius:14px;font-size:.875rem;line-height:1.45;word-wrap:break-word}
.emis-chat-bubble-text{margin:0;white-space:pre-wrap}
.emis-chat-msg.in .emis-chat-bubble{background:var(--color-muted);color:var(--color-foreground);border-bottom-left-radius:4px}
.emis-chat-msg.out .emis-chat-bubble{background:var(--color-primary);color:var(--color-primary-foreground);border-bottom-right-radius:4px}

.emis-chat-typing{display:flex;gap:3px;align-items:center;padding:.2rem .1rem}
.emis-chat-typing span{width:6px;height:6px;border-radius:50%;background:var(--color-muted-foreground);animation:emisblink 1.2s infinite}
.emis-chat-typing span:nth-child(2){animation-delay:.2s}
.emis-chat-typing span:nth-child(3){animation-delay:.4s}
@keyframes emisblink{0%,60%,100%{opacity:.3}30%{opacity:1}}

.emis-chat-quick{display:flex;flex-wrap:wrap;gap:.35rem;padding:0 .6rem .5rem;background:var(--color-background)}
.emis-chat-quick-chip{border:1px solid var(--color-border);background:var(--color-card);color:var(--color-foreground);border-radius:999px;padding:.3rem .6rem;font-size:.72rem;font-family:inherit;cursor:pointer;text-align:left}
.emis-chat-quick-chip:hover{background:var(--color-accent)}

.emis-chat-status{margin:0;padding:.15rem .85rem;font-size:.72rem;color:var(--color-muted-foreground)}

.emis-chat-composer{border-top:1px solid var(--color-border);padding:.5rem;background:var(--color-card)}
.emis-chat-composer-row{display:flex;align-items:flex-end;gap:.4rem}
.emis-chat-input{flex:1;resize:none;border:1px solid var(--color-border);border-radius:10px;padding:.45rem .6rem;font-size:.875rem;font-family:inherit;background:var(--color-background);color:var(--color-foreground);max-height:96px;outline:none}
.emis-chat-input:focus{border-color:var(--color-ring)}
.emis-chat-mic{width:36px;height:36px;border-radius:50%;border:1px solid var(--color-border);background:var(--color-background);color:var(--color-foreground);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0}
.emis-chat-mic:hover{background:var(--color-accent)}
.emis-chat-mic svg{width:16px;height:16px}
.emis-chat-mic[data-on="true"]{background:var(--color-destructive);border-color:transparent;color:var(--color-destructive-foreground,#fff);animation:emis-mic-pulse 1.3s ease-in-out infinite}
@keyframes emis-mic-pulse{0%,100%{box-shadow:0 0 0 0 color-mix(in oklab,var(--color-destructive) 55%,transparent)}50%{box-shadow:0 0 0 6px color-mix(in oklab,var(--color-destructive) 0%,transparent)}}
.emis-chat-send{width:36px;height:36px;border-radius:50%;background:var(--color-primary);color:var(--color-primary-foreground);border:none;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
.emis-chat-send:disabled{opacity:.45;cursor:not-allowed}
.emis-chat-send svg{width:16px;height:16px}

.emis-chat-history{flex:1;min-height:0;overflow-y:auto;padding:.5rem;display:flex;flex-direction:column;gap:.35rem;background:var(--color-background)}
.emis-chat-hist-item{display:flex;align-items:center;gap:.4rem;padding:.5rem .6rem;border-radius:10px;border:1px solid transparent;cursor:pointer}
.emis-chat-hist-item:hover{background:var(--color-muted)}
.emis-chat-hist-item[data-active="true"]{border-color:var(--color-border);background:var(--color-card)}
.emis-chat-hist-main{display:flex;flex-direction:column;min-width:0;flex:1}
.emis-chat-hist-title{font-size:.82rem;font-weight:700;color:var(--color-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.emis-chat-hist-meta{font-size:.68rem;color:var(--color-muted-foreground)}
.emis-chat-hist-del{width:26px;height:26px;border-radius:50%;border:none;background:transparent;color:var(--color-muted-foreground);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0}
.emis-chat-hist-del:hover{background:var(--color-accent);color:var(--color-foreground)}
.emis-chat-hist-del svg{width:14px;height:14px}
`;
