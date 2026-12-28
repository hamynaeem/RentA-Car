import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'pkr', standalone: true })
export class CurrencyPkrPipe implements PipeTransform {
  transform(value: number | string | null | undefined, currency = 'PKR'): string {
    const num = Number(value) || 0;
    return `${currency} ${num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }
}
