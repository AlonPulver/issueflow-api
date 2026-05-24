import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { entities } from './issueflow/entities';
import { IssueflowModule } from './issueflow/issueflow.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USER ?? 'issueflow',
      password: process.env.DB_PASSWORD ?? 'issueflow',
      database: process.env.DB_NAME ?? 'issueflow',
      entities,
      synchronize: true,
    }),
    IssueflowModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
