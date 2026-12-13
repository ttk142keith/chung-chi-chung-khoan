// Phase 2. Phần học sở hữu điều hướng; Quảng trường chỉ quản lý nội dung bên trong host.
export function attachPlaza(root, loadPlaza) {
  const buttons = [];
  const navEvents = ['pagehide', 'popstate', 'hashchange'];
  let current = null;

  function close() {
    if (!current) return;
    const { dialog, controller } = current;
    current = null;
    for (const event of navEvents) window.removeEventListener(event, close);
    controller.abort();
    dialog.close();
    dialog.remove();
  }

  async function open() {
    const uid = window.__CCCM_AUTH?.uid;
    if (!uid || current || root.hidden || !root.isConnected) return;
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', 'Quảng trường');
    dialog.className = 'plaza';
    dialog.innerHTML = `
      <button type="button" class="btn btn-sec" autofocus>← Quay lại trang học</button>
      <div role="status">Đang mở Quảng trường…</div>
      <div class="plaza-content"></div>`;
    const controller = new AbortController();
    const { signal } = controller;
    const status = dialog.querySelector('[role="status"]');
    const host = dialog.querySelector('.plaza-content');
    current = { dialog, controller };
    dialog.querySelector('button').addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    for (const event of navEvents) window.addEventListener(event, close);
    document.body.append(dialog);
    dialog.showModal();
    try {
      const { mount } = await loadPlaza();
      if (signal.aborted) return;
      if (window.__CCCM_AUTH?.uid !== uid) return close();
      await mount({ host, uid, signal });
      if (!signal.aborted) status.remove();
    } catch (error) {
      if (signal.aborted) return;
      controller.abort();
      host.replaceChildren();
      status.textContent = 'Chưa mở được Quảng trường. Bạn có thể quay lại trang học và thử lại sau.';
      console.error('Không mở được Quảng trường', error);
    }
  }

  // Hai màn này dùng chung một phiên học. Trong môn, khi luyện đề và thi thử không có lối vào.
  for (const grid of root.querySelectorAll('#progGrid, #subGrid')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-sec';
    button.textContent = 'Đi đến Quảng trường';
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', open);
    grid.after(button);
    buttons.push(button);
  }
  window.addEventListener('cccm:app-leave', () => {
    close();
    buttons.forEach(button => button.remove());
  }, { once: true });
}
