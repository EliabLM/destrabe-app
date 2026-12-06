export class ActiveServiceError extends Error {
  readonly status = 409;
  readonly code = 'ACTIVE_SERVICE';
  constructor() {
    super('Tienes un servicio activo; termínalo o cancélalo antes de eliminar tu cuenta');
  }
}

export async function deleteAccount(_userId: string): Promise<void> {}
