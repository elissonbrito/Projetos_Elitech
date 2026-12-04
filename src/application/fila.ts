/**
 * Executa as tarefas de uma mesma chave uma de cada vez, na ordem de chegada.
 * Cada alteração faz "ler → alterar → gravar"; em fila, uma não apaga a outra.
 */
export function criarFila() {
  const ultimas = new Map<string, Promise<unknown>>();
  return function emFila<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
    const anterior = ultimas.get(chave) ?? Promise.resolve();
    const atual = anterior.catch(() => undefined).then(tarefa);
    const marcador = atual.catch(() => undefined);
    ultimas.set(chave, marcador);
    marcador.then(() => {
      if (ultimas.get(chave) === marcador) ultimas.delete(chave);
    });
    return atual;
  };
}
