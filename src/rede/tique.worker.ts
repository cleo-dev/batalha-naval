// Marca o tempo fora da página: abas em segundo plano têm os próprios timers atrasados pelo navegador,
// o que faria a conexão parecer perdida.
setInterval(() => postMessage(0), 1000);
