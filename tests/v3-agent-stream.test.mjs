import test from 'node:test';
import assert from 'node:assert/strict';
import { readAgentStream } from '../public/v3-agent-stream.mjs';

function response(chunks) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    }
  }), { headers: { 'Content-Type': 'text/event-stream' } });
}
function frame(seq, type, payload = {}) {
  return `event: ${type}\ndata: ${JSON.stringify({ requestId: 'r1', seq, type, payload })}\n\n`;
}

test('split SSE frames update real progress and return the completed reply', async () => {
  const events = [];
  const data = frame(1, 'accepted') + frame(2, 'tool_start', { toolId: 't1', name: 'search_nearby' }) +
    frame(3, 'tool_end', { toolId: 't1', name: 'search_nearby', status: '完成' }) +
    frame(4, 'answer_delta', { text: '附近有' }) + frame(5, 'result', { reply: { answer: '附近有小吃。' } }) + frame(6, 'done');
  const reply = await readAgentStream(response([data.slice(0, 37), data.slice(37, 103), data.slice(103)]),
    event => events.push(event.type));
  assert.deepEqual(events, ['accepted', 'tool_start', 'tool_end', 'answer_delta', 'result']);
  assert.equal(reply.answer, '附近有小吃。');
});

test('truncated stream cannot be presented as a completed answer', async () => {
  await assert.rejects(readAgentStream(response([frame(1, 'accepted') + frame(2, 'answer_delta', { text: '未完' })]),
    () => {}), /未完成/);
});
