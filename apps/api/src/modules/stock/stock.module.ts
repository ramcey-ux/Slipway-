import { Global, Module } from '@nestjs/common';
import { StockEngineService } from './stock-engine.service';

@Global()
@Module({
  providers: [StockEngineService],
  exports: [StockEngineService],
})
export class StockModule {}
