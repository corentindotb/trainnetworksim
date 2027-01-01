import { describe } from 'vitest';
import { jouable } from './outils';

describe('leçons et services régionaux', () => { for (const id of ['repere', 'signaux', 'vitesse', 'regio1', 'regio2', 'regio3', 'regio4']) jouable(id); });
