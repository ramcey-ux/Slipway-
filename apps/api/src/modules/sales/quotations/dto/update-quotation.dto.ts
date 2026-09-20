import { CreateQuotationDto } from './create-quotation.dto';

// A quotation update replaces the full header + line set. Only allowed
// while status = DRAFT (enforced in QuotationsService.update()).
export class UpdateQuotationDto extends CreateQuotationDto {}
