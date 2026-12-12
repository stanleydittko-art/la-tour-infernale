// 6-bridge.js — pont unique « effort → récompense ».
// Toute récompense conditionnée à un effort passe ici (jamais de court-circuit),
// ce qui permettra de brancher pubs récompensées / gemmes en mode COMMERCIAL.
import { CONFIG } from './1-config.js';

export const EffortBridge = {
  requestAction(actionType, difficulty, onSuccess, onFail) {
    if (CONFIG.MODE === 'DEV') {
      if (onSuccess) onSuccess({ actionType, difficulty });
      return true;
    }
    // COMMERCIAL : à brancher plus tard (pub récompensée, gemmes…).
    if (onFail) onFail({ actionType, reason: 'not-implemented' });
    return false;
  },
};
