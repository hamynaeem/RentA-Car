import { TestBed } from '@angular/core/testing';

import { creditCardService } from './creditcard.service';

describe('creditCardService', () => {
  let service: creditCardService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(creditCardService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
