// Segredos FALSOS para os testes de mascaramento de log. Montados em partes para que o
// varredor de segredos (npm run env:check) não os confunda com uma chave real no código.
export const FAKE_OPENAI_KEY = ['sk', 'proj', 'AbCdEf1234567890xyz'].join('-')
