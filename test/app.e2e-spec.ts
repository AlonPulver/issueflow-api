import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';

describe('IssueFlow API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function login() {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'admin' })
      .expect(201);

    return response.body.accessToken as string;
  }

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('IssueFlow is running!');
  });

  it('/users (GET) requires JWT', () => {
    return request(app.getHttpServer()).get('/users').expect(401);
  });

  it('runs an authenticated project and ticket workflow', async () => {
    const token = await login();
    const auth = { Authorization: `Bearer ${token}` };
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;

    await request(app.getHttpServer()).get('/users').set(auth).expect(200);

    const developer = await request(app.getHttpServer())
      .post('/users')
      .set(auth)
      .send({
        username: `dev-${suffix}`,
        email: `dev-${suffix}@example.com`,
        fullName: 'Workflow Developer',
        role: 'DEVELOPER',
        password: 'secret',
      })
      .expect(201);

    const project = await request(app.getHttpServer())
      .post('/projects')
      .set(auth)
      .send({
        name: `Workflow Project ${suffix}`,
        description: 'Created by e2e workflow',
        ownerId: developer.body.id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/projects/${project.body.id}/members`)
      .set(auth)
      .send({ userId: developer.body.id })
      .expect(201);

    const ticket = await request(app.getHttpServer())
      .post('/tickets')
      .set(auth)
      .send({
        title: `Workflow Ticket ${suffix}`,
        description: 'Created by e2e workflow',
        type: 'BUG',
        projectId: project.body.id,
      })
      .expect(201);

    expect(ticket.body).toMatchObject({
      title: `Workflow Ticket ${suffix}`,
      projectId: project.body.id,
      assigneeId: developer.body.id,
      status: 'TODO',
    });

    const movedForward = await request(app.getHttpServer())
      .patch(`/tickets/${ticket.body.id}`)
      .set(auth)
      .send({ version: ticket.body.version, status: 'IN_PROGRESS' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/tickets/${ticket.body.id}`)
      .set(auth)
      .send({ version: movedForward.body.version, status: 'TODO' })
      .expect(400);
  });
});
