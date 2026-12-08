export async function readAgentStream(response, onEvent, signal) {
  if (!response.body) throw new Error('服务未提供流式内容，请重试。');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', requestId = '', lastSeq = 0, result = null;
  const cancel = () => { reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
      const { value, done } = await reader.read();
      if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');
      if (buffer.length > 1000000) throw new Error('服务返回的片段过长。');
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = block.split('\n').filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).trimStart()).join('\n');
        if (!data) continue;
        const event = JSON.parse(data);
        if (typeof event.requestId !== 'string' || !Number.isInteger(event.seq) ||
            !event.payload || typeof event.payload !== 'object') throw new Error('服务事件格式无效。');
        if (!requestId) {
          if (event.type !== 'accepted') throw new Error('服务缺少接收确认。');
          requestId = event.requestId;
        }
        if (event.requestId !== requestId || event.seq <= lastSeq) continue;
        lastSeq = event.seq;
        if (event.type === 'error') throw new Error(event.payload.message || '助手处理失败。');
        if (event.type === 'result') {
          result = event.payload.reply;
          if (!result || typeof result.answer !== 'string') throw new Error('助手未返回有效回答。');
        }
        if (event.type === 'done') {
          if (!result) throw new Error('助手未返回完整结果。');
          return result;
        }
        onEvent(event);
      }
      if (done) throw new Error('连接已中断，本次回答未完成，请重试。');
    }
  } finally {
    signal?.removeEventListener('abort', cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
