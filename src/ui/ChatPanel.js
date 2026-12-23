export function mountChatPanel(container, socketClient) {
  const form = container.querySelector('.chat-form');
  const input = container.querySelector('.chat-input');
  const list = container.querySelector('.chat-list');
  const cleanups = [];

  function appendMessage(message) {
    const item = document.createElement('article');
    item.className = 'chat-message';
    const time = new Date(message.sentAt).toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
    });
    item.innerHTML = `
      <div>
        <b>${escapeHtml(message.playerName)}</b>
        <time>${time}</time>
      </div>
      <p>${escapeHtml(message.message)}</p>
    `;
    list.append(item);
    list.scrollTop = list.scrollHeight;
  }

  function escapeHtml(value) {
    const element = document.createElement('span');
    element.textContent = value;
    return element.innerHTML;
  }

  const removeMessageListener = socketClient.on('chat:message', appendMessage);
  cleanups.push(removeMessageListener);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message) return;
    input.disabled = true;
    const response = await socketClient.sendChat(message);
    input.disabled = false;
    if (response.ok) {
      input.value = '';
    }
  };
  form.addEventListener('submit', handleSubmit);
  cleanups.push(() => form.removeEventListener('submit', handleSubmit));

  return () => cleanups.splice(0).forEach((cleanup) => cleanup());
}
