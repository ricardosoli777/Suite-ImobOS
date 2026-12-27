// Executado dentro do backend: dados isolados, sem envio de mensagens e com limpeza.
const { PrismaClient } = require('@prisma/client');
const Fastify = require('fastify');
const jwt = require('@fastify/jwt');
const p = new PrismaClient();
(async () => {
  const app = Fastify();
  await app.register(jwt, { secret: process.env.JWT_SECRET });
  const suffix = require('node:crypto').randomUUID();
  const user = await p.user.create({ data: { email: `qa-writes-${suffix}@example.invalid` } });
  const workspace = await p.workspace.create({ data: { name: `QA writes ${suffix}` } });
  let contact;
  try {
    await p.workspaceMember.create({ data: { userId: user.id, workspaceId: workspace.id, role: 'OWNER' } });
    const session = await p.authSession.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + 300000) } });
    const token = app.jwt.sign({ sub: user.id, jti: session.id, purpose: 'session' }, { expiresIn: '5m' });
    const headers = { Authorization: `Bearer ${token}`, 'X-Workspace-Id': workspace.id, Origin: 'https://dmflow.arkitekt.space' };
    async function request(path, method = 'GET', body, expected = 200) {
      const response = await fetch(`http://localhost:4000${path}`, { method, headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      const result = response.status === 204 ? null : await response.json();
      if (response.status !== expected) throw Error(`${method} ${path}: ${response.status} ${JSON.stringify(result)}`);
      console.log(`${method} ${path.split('/')[1]}: ${response.status}`);
      return result;
    }
    const definition = { start: 'hello', nodes: [{ id: 'hello', type: 'message', text: 'Olá', next: 'end' }, { id: 'end', type: 'end' }] };
    const flow = await request('/flows', 'POST', { name: 'QA original', definition }, 201);
    await request(`/flows/${flow.id}`, 'PUT', { name: 'QA renomeado', definition, approve: true });
    const saved = await request(`/flows/${flow.id}`);
    if (saved.name !== 'QA renomeado' || saved.state !== 'ready') throw Error('Persistência inválida');
    contact = await p.contact.create({ data: { workspaceId: workspace.id, igsid: `qa-${suffix}`, name: 'QA contato' } });
    await p.message.create({ data: { contactId: contact.id, direction: 'inbound', content: 'QA local' } });
    const run = await p.flowRun.create({ data: { contactId: contact.id, flowId: flow.id, currentNode: 'hello', status: 'done' } });
    await p.flowStep.create({ data: { flowRunId: run.id, nodeId: 'hello' } });
    await request(`/contacts/${contact.id}`, 'PATCH', { name: 'QA editado' });
    await request(`/contacts/${contact.id}`, 'DELETE', undefined, 204);
    if (await p.contact.count({ where: { id: contact.id } }) || await p.message.count({ where: { contactId: contact.id } }) || await p.flowRun.count({ where: { contactId: contact.id } })) throw Error('Exclusão incompleta');
    await request(`/flows/${flow.id}`, 'DELETE', undefined, 204);
    console.log('PASS: salvar, renomear, aprovar, editar e excluir contato/conversa com histórico e execução.');
  } finally {
    // Escopo exclusivo do workspace temporário criado acima.
    const contacts = await p.contact.findMany({ where: { workspaceId: workspace.id }, select: { id: true } });
    const ids = contacts.map(item => item.id);
    await p.message.deleteMany({ where: { contactId: { in: ids } } });
    await p.flowRun.deleteMany({ where: { contactId: { in: ids } } });
    await p.contact.deleteMany({ where: { workspaceId: workspace.id } });
    await p.flow.deleteMany({ where: { workspaceId: workspace.id } });
    await p.workspaceMember.deleteMany({ where: { workspaceId: workspace.id } });
    await p.workspace.delete({ where: { id: workspace.id } });
    await p.user.delete({ where: { id: user.id } });
    await app.close();
    await p.$disconnect();
    console.log('QA cleanup complete');
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
