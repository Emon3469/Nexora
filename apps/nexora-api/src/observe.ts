import { createObserveModule } from '@nestjs/observe';

// appKey / appSecret are read from OBSERVE_APP_KEY / OBSERVE_APP_SECRET.
// Without them the agent stays off and only logs a warning at startup.
export const { ObserveModule, ObserveInstrument } = createObserveModule();
