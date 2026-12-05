// SupportAI chat widget: add <script src="https://support.amritkumar.dev/widget.js" defer></script> to any page.
(function () {
  if (window.__supportaiWidget) return
  window.__supportaiWidget = true
  var origin = new URL(document.currentScript.src).origin
  var chat = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/></svg>'
  var close = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'

  var frame = document.createElement('iframe')
  frame.title = 'Customer support chat'
  frame.style.cssText = 'position:fixed;right:20px;bottom:90px;width:min(380px,calc(100vw - 40px));height:min(560px,calc(100vh - 120px));border:0;border-radius:24px;box-shadow:0 20px 60px rgba(0,0,0,.25);z-index:2147483646;display:none;background:#fff'

  var btn = document.createElement('button')
  btn.type = 'button'
  btn.setAttribute('aria-label', 'Open support chat')
  btn.setAttribute('aria-expanded', 'false')
  btn.innerHTML = chat
  btn.style.cssText = 'position:fixed;right:20px;bottom:20px;width:56px;height:56px;border:0;border-radius:16px;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.3);z-index:2147483647'
  btn.onclick = function () {
    var open = frame.style.display === 'none'
    if (open && !frame.src) frame.src = origin + '/#/embed' // load the chat only when first opened
    frame.style.display = open ? 'block' : 'none'
    btn.innerHTML = open ? close : chat
    btn.setAttribute('aria-expanded', String(open))
    btn.setAttribute('aria-label', open ? 'Close support chat' : 'Open support chat')
  }
  document.body.appendChild(frame)
  document.body.appendChild(btn)
})()
