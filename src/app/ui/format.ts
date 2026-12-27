import { Pipe, PipeTransform } from '@angular/core';
import { ukDate, ukTime } from '../../core/text';
import { ActivityStatus, Purpose, VehicleType, VisitStatus } from '../../core/types';

@Pipe({ name: 'ukTime' })
export class UkTimePipe implements PipeTransform {
  transform = ukTime;
}
@Pipe({ name: 'ukDate' })
export class UkDatePipe implements PipeTransform {
  transform = ukDate;
}

const WORDS: Record<Purpose | VehicleType | VisitStatus | ActivityStatus, string> = {
  COLLECTING: 'Collecting', DELIVERING: 'Delivering',
  VAN: 'Van', RIGID: 'Rigid', ARTIC: 'Artic', OTHER: 'Other',
  AT_GATE: 'At gate', ON_SITE: 'On site', DEPARTED: 'Departed', CANCELLED: 'Cancelled',
  AWAITING: 'Awaiting direction', BOOKED: 'Booked', COMPLETED: 'Completed', NOT_COMPLETED: 'Not completed',
};
@Pipe({ name: 'words' })
export class WordsPipe implements PipeTransform {
  transform = (code: string) => WORDS[code as keyof typeof WORDS] ?? code;
}
const TONE: Record<string, string> = { AWAITING: 'wait', AT_GATE: 'wait', ON_SITE: 'ok', BOOKED: 'ok', NOT_COMPLETED: 'stop', CANCELLED: 'stop' };
@Pipe({ name: 'tone' })
export class TonePipe implements PipeTransform {
  transform = (code: string) => `badge ${TONE[code] ?? ''}`;
}
@Pipe({ name: 'titlecase' })
export class NamePipe implements PipeTransform {
  transform = (name: string) => name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}
export const FORMAT = [UkTimePipe, UkDatePipe, WordsPipe, TonePipe, NamePipe];
