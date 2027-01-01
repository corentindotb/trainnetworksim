import { describe } from 'vitest';
import { jouable } from './outils';

describe('grandes lignes et TGV', () => { for (const id of ['loco1', 'loco2', 'loco3', 'tgv1', 'tgv2', 'tgv3']) jouable(id); });
