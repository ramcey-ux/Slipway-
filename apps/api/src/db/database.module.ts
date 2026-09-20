import { Global, Module } from '@nestjs/common';
import { createDb } from './kysely';

export const KYSELY_CONNECTION = 'KYSELY_CONNECTION';

@Global()
@Module({
  providers: [
    {
      provide: KYSELY_CONNECTION,
      useFactory: () => createDb(),
    },
  ],
  exports: [KYSELY_CONNECTION],
})
export class DatabaseModule {}
