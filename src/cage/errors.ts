// Ajan, kafesin yasakladigi bir islemi denediginde firlatilir.
// Bu bir guvenlik sinyalidir, siradan bir hata degil.
export class CageViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CageViolationError";
  }
}
