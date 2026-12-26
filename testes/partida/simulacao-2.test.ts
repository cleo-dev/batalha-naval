import { it } from 'vitest';
import { simularQuedas, simularRepeticoes } from '../mesa';

// Dividido em três arquivos, que o Vitest roda em paralelo. Somados, são 300 partidas de cada tipo.
it('T-40 e T-41: partidas 100 a 199 terminam iguais nos dois lados', () => simularRepeticoes(100, 200), 60_000);
it('T-42: partidas 100 a 199 resistem a quedas e recargas', () => simularQuedas(100, 200), 60_000);
