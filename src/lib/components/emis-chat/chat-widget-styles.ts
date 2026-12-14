// EMIS chatbot widget styles — themed with the site's semantic design tokens.
export const chatWidgetStyles = `
.emis-chat-launcher-wrap{position:fixed;right:1.25rem;bottom:1.25rem;z-index:9998;display:flex;flex-direction:column;align-items:flex-end;gap:.5rem}
.emis-chat-launcher{width:56px;height:56px;border-radius:50%;background:var(--color-primary);color:var(--color-primary-foreground);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px -6px color-mix(in oklab,var(--color-primary) 55%,transparent);cursor:pointer;border:none;position:relative;transition:transform .15s ease}
body:has([role="dialog"][aria-modal="true"]) .emis-chat-launcher-wrap{display:none}
@media(max-width:767px){
  .emis-chat-launcher-wrap{position:static;padding:0 1rem max(1rem,env(safe-area-inset-bottom))}
  .emis-chat-launcher{width:auto;height:44px;padding:0 1rem;gap:.5rem;border-radius:2rem}
  .emis-chat-launcher::after{content:"Ask EMIS"}
  .emis-chat-teaser{display:none}
}
.emis-chat-launcher:hover{transform:scale(1.06)}
.emis-chat-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:var(--color-destructive);color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 4px}
.emis-chat-teaser{max-width:240px;background:var(--color-card);color:var(--color-foreground);border:1px solid var(--color-border);border-radius:12px 12px 2px 12px;padding:.6rem .9rem;font-size:.8125rem;box-shadow:0 6px 18px -8px rgba(0,0,0,.25);cursor:pointer;position:relative;line-height:1.4}
.emis-chat-teaser-x{position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:var(--color-muted-foreground);color:#fff;border:none;font-size:14px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.emis-chat-panel{position:fixed;right:1.25rem;bottom:1.25rem;z-index:9999;width:min(380px,calc(100vw - 2rem));height:min(640px,calc(100dvh - 7rem));background:var(--color-card);border:1px solid var(--color-border);border-radius:16px;box-shadow:0 20px 50px -12px rgba(0,0,0,.35);display:flex;flex-direction:column;overflow:hidden;font-family:'Mulish',sans-serif}
.emis-chat-header{display:flex;align-items:center;justify-content:space-between;padding:.85rem 1rem;background:var(--color-primary);color:var(--color-primary-foreground)}
.emis-chat-header-info{display:flex;align-items:center;gap:.6rem}
.emis-chat-avatar{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center}
.emis-chat-title{font-weight:800;font-size:.95rem;line-height:1.2}
.emis-chat-sub{font-size:.75rem;opacity:.85}
.emis-chat-close{background:none;border:none;color:inherit;font-size:24px;line-height:1;cursor:pointer;opacity:.85;padding:0 0 0 .5rem}
.emis-chat-close:hover{opacity:1}
.emis-chat-body{flex:1;min-height:0;display:flex;flex-direction:column}
.emis-chat-loading{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.6rem;color:var(--color-muted-foreground);font-size:.85rem;padding:1rem;text-align:center}
.emis-chat-err{color:var(--color-destructive)}
.emis-chat-thread{flex:1;min-height:0;overflow-y:auto;padding:.75rem;display:flex;flex-direction:column;gap:.5rem;background:var(--color-background)}
.emis-chat-history{align-self:center;background:none;border:none;color:var(--color-primary);font-size:.75rem;cursor:pointer;font-weight:600;padding:.25rem}
.emis-chat-msg{display:flex;flex-direction:column;max-width:85%}
.emis-chat-msg.in{align-self:flex-start}
.emis-chat-msg.out{align-self:flex-end;align-items:flex-end}
.emis-chat-bubble{padding:.55rem .75rem;border-radius:14px;font-size:.875rem;line-height:1.45;word-wrap:break-word}
.emis-chat-msg.in .emis-chat-bubble{background:var(--color-muted);color:var(--color-foreground);border-bottom-left-radius:4px}
.emis-chat-msg.out .emis-chat-bubble{background:var(--color-primary);color:var(--color-primary-foreground);border-bottom-right-radius:4px}
.emis-chat-bubble-text{margin:0}
.emis-chat-meta{font-size:.65rem;color:var(--color-muted-foreground);margin-top:2px;padding:0 .25rem}
.emis-chat-sys{align-self:center;text-align:center}
.emis-chat-sys span{font-size:.72rem;color:var(--color-muted-foreground);background:var(--color-muted);padding:.2rem .6rem;border-radius:10px}
.emis-chat-typing{align-self:flex-start;display:flex;gap:3px;padding:.5rem .75rem;background:var(--color-muted);border-radius:14px;border-bottom-left-radius:4px}
.emis-chat-typing span{width:6px;height:6px;border-radius:50%;background:var(--color-muted-foreground);animation:emisblink 1.2s infinite}
.emis-chat-typing span:nth-child(2){animation-delay:.2s}
.emis-chat-typing span:nth-child(3){animation-delay:.4s}
@keyframes emisblink{0%,60%,100%{opacity:.3}30%{opacity:1}}
.emis-chat-quick{display:flex;flex-wrap:wrap;gap:.4rem;padding:.5rem .75rem;border-top:1px solid var(--color-border)}
.emis-chat-quick-chip{background:var(--color-accent);color:var(--color-accent-foreground);border:1px solid var(--color-border);border-radius:14px;padding:.35rem .65rem;font-size:.78rem;cursor:pointer;font-family:inherit}
.emis-chat-quick-chip:hover{background:var(--color-primary);color:var(--color-primary-foreground)}
.emis-chat-card{margin:.6rem .75rem;padding:.75rem;background:var(--color-card);border:1px solid var(--color-border);border-radius:12px;text-align:center}
.emis-chat-card-q{margin:0 0 .6rem;font-size:.85rem;font-weight:600;color:var(--color-foreground)}
.emis-chat-type-opts{display:flex;gap:.5rem;justify-content:center}
.emis-chat-btn{background:var(--color-primary);color:var(--color-primary-foreground);border:none;border-radius:8px;padding:.5rem .9rem;font-size:.85rem;cursor:pointer;font-family:inherit;font-weight:600}
.emis-chat-btn:hover{opacity:.9}
.emis-chat-feedback{display:flex;gap:1rem;justify-content:center}
.emis-chat-feedback button{background:none;border:none;cursor:pointer;font-size:24px}
.emis-chat-status{font-size:.72rem;color:var(--color-muted-foreground);text-align:center;padding:.25rem .75rem}
.emis-chat-composer{border-top:1px solid var(--color-border);padding:.5rem;background:var(--color-card)}
.emis-chat-chip{display:flex;align-items:center;gap:.4rem;background:var(--color-muted);border-radius:8px;padding:.25rem .5rem;font-size:.72rem;margin-bottom:.4rem}
.emis-chat-chip-prog{color:var(--color-primary);font-weight:600}
.emis-chat-chip-fail{color:var(--color-destructive)}
.emis-chat-chip button{background:none;border:none;cursor:pointer;color:var(--color-muted-foreground);font-size:14px;line-height:1}
.emis-chat-composer-row{display:flex;align-items:flex-end;gap:.4rem}
.emis-chat-attach{cursor:pointer;color:var(--color-muted-foreground);display:flex;padding:.4rem;border-radius:8px}
.emis-chat-attach:hover{background:var(--color-muted)}
.emis-chat-input{flex:1;resize:none;border:1px solid var(--color-border);border-radius:10px;padding:.45rem .6rem;font-size:.875rem;font-family:inherit;background:var(--color-background);color:var(--color-foreground);max-height:96px;outline:none}
.emis-chat-input:focus{border-color:var(--color-ring)}
.emis-chat-send{width:36px;height:36px;border-radius:50%;background:var(--color-primary);color:var(--color-primary-foreground);border:none;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
.emis-chat-send:disabled{opacity:.45;cursor:not-allowed}
.emis-chat-form{padding:.75rem;display:flex;flex-direction:column;gap:.6rem;overflow-y:auto;flex:1;min-height:0}
.emis-chat-field{display:flex;flex-direction:column;gap:.25rem}
.emis-chat-label{font-size:.78rem;font-weight:700;color:var(--color-foreground)}
.emis-chat-req{color:var(--color-destructive);margin-left:2px}
.emis-chat-textarea{width:100%;border:1px solid var(--color-border);border-radius:8px;padding:.45rem .6rem;font-size:.875rem;font-family:inherit;background:var(--color-background);color:var(--color-foreground);outline:none;min-height:64px;resize:vertical}
.emis-chat-textarea:focus{border-color:var(--color-ring)}
.emis-chat-phone{display:flex;gap:.4rem;position:relative}
.emis-chat-dial{white-space:nowrap;border:1px solid var(--color-border);border-radius:8px;background:var(--color-background);color:var(--color-foreground);padding:.45rem .5rem;font-size:.8rem;cursor:pointer;font-family:inherit}
.emis-chat-countries{position:absolute;z-index:10;top:2.6rem;left:0;width:15rem;max-height:14rem;overflow-y:auto;border:1px solid var(--color-border);border-radius:8px;background:var(--color-popover);color:var(--color-popover-foreground);box-shadow:0 8px 24px -8px rgba(0,0,0,.3)}
.emis-chat-country-search{width:100%;border:none;border-bottom:1px solid var(--color-border);padding:.4rem .5rem;font-size:.8rem;background:transparent;color:inherit;outline:none}
.emis-chat-country-opt{padding:.35rem .5rem;font-size:.8rem;cursor:pointer}
.emis-chat-country-opt:hover{background:var(--color-accent)}
.emis-chat-consent{font-size:.75rem}
.emis-chat-consent-row{display:flex;align-items:flex-start;gap:.4rem}
.emis-chat-consent-text{color:var(--color-muted-foreground);line-height:1.4}
.emis-chat-form-err{font-size:.75rem;color:var(--color-destructive);margin:0}
.emis-chat-submit{background:var(--color-primary);color:var(--color-primary-foreground);border:none;border-radius:8px;padding:.55rem;font-size:.875rem;font-weight:600;cursor:pointer;font-family:inherit}
.emis-chat-submit:disabled{opacity:.55;cursor:not-allowed}
.emis-chat-thanks{padding:1.5rem 1rem;text-align:center;color:var(--color-foreground);font-size:.9rem}
.emis-chat-att-img{max-width:100%;border-radius:8px;display:block;margin-top:.3rem}
.emis-chat-att-media{max-width:100%;border-radius:8px;margin-top:.3rem}
.emis-chat-att-audio{width:100%;margin-top:.3rem}
.emis-chat-att-file{display:inline-block;margin-top:.3rem;font-size:.78rem;color:inherit;text-decoration:underline}
.emis-chat-head-actions{display:flex;align-items:center;gap:.15rem;flex-shrink:0}
.emis-chat-icon-btn{width:30px;height:30px;border-radius:50%;border:none;background:transparent;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.85;padding:0}
.emis-chat-icon-btn:hover{background:color-mix(in oklab,currentColor 18%,transparent);opacity:1}
.emis-chat-icon-btn svg{width:16px;height:16px}
.emis-chat-history{flex:1;min-height:0;overflow-y:auto;padding:.5rem;display:flex;flex-direction:column;gap:.35rem;background:var(--color-background)}
.emis-chat-hist-item{display:flex;align-items:center;gap:.5rem;padding:.5rem .6rem;border-radius:10px;border:1px solid var(--color-border);background:var(--color-card);cursor:pointer;text-align:left;font-family:inherit;color:var(--color-foreground);width:100%}
.emis-chat-hist-item:hover{background:var(--color-accent)}
.emis-chat-hist-item[data-active="true"]{border-color:var(--color-primary)}
.emis-chat-hist-main{flex:1;min-width:0}
.emis-chat-hist-title{font-size:.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.emis-chat-hist-meta{font-size:.7rem;color:var(--color-muted-foreground);margin-top:.1rem}
.emis-chat-hist-del{width:26px;height:26px;border-radius:50%;border:none;background:transparent;color:var(--color-muted-foreground);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0}
.emis-chat-hist-del:hover{background:color-mix(in oklab,var(--color-destructive) 16%,transparent);color:var(--color-destructive)}
.emis-chat-hist-del svg{width:14px;height:14px}
.emis-chat-empty{padding:1.5rem .75rem;text-align:center;font-size:.8rem;color:var(--color-muted-foreground)}
.emis-chat-mic{width:36px;height:36px;border-radius:50%;border:1px solid var(--color-border);background:var(--color-background);color:var(--color-foreground);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0}
.emis-chat-mic:hover{background:var(--color-accent)}
.emis-chat-mic svg{width:16px;height:16px}
.emis-chat-mic[data-on="true"]{background:var(--color-destructive);border-color:transparent;color:var(--color-destructive-foreground,#fff);animation:emis-mic-pulse 1.3s ease-in-out infinite}
@keyframes emis-mic-pulse{0%,100%{box-shadow:0 0 0 0 color-mix(in oklab,var(--color-destructive) 55%,transparent)}50%{box-shadow:0 0 0 6px color-mix(in oklab,var(--color-destructive) 0%,transparent)}}
.emis-chat-note{padding:.15rem .85rem .35rem;font-size:.72rem;color:var(--color-muted-foreground)}
`;
