// Gerador local de propostas de trabalho (3 exemplos) por disciplina.
// Se a variável AI_API_KEY estiver configurada, o servidor tenta primeiro
// uma IA externa compatível com OpenAI e usa este gerador como plano B.

const DISCIPLINES = {
  portugues: {
    label: 'Português', emoji: '📖',
    f1: { pergunta: (s) => `O que é "${s}"? Pesquisem em livros, dicionários e textos da disciplina e expliquem com suas próprias palavras, sem copiar e colar.`, dica: 'Anotem definições, exemplos de autores e uma pequena comparação entre o sentido literal e o sentido figurado.' },
    f2: { pergunta: (s) => `Encontrem exemplos reais de "${s}" em notícias, propagandas, redes sociais ou conversas do dia a dia da turma.`, dica: 'Registrem cada exemplo com onde foi encontrado e por que ele representa o tema.' },
    f3: { pergunta: (s) => `Produzam um texto da equipe (cartaz, crônica, campanha ou convite) aplicando "${s}" de forma criativa para a turma.`, dica: 'Caprichem na escrita: título, introdução, desenvolvimento e conclusão bem organizados.' }
  },
  matematica: {
    label: 'Matemática', emoji: '📐',
    f1: { pergunta: (s) => `Quais são os conceitos, fórmulas e regras de "${s}"? Expliquem cada um com suas palavras.`, dica: 'Montem um quadro com a definição, a fórmula e um exemplo resolvido passo a passo.' },
    f2: { pergunta: (s) => `Procurem situações do cotidiano (compras, jogos, medidas, bateria do celular, esportes) onde "${s}" aparece.`, dica: 'Tragam números reais e mostrem como a matemática resolve cada situação.' },
    f3: { pergunta: (s) => `Criem um problema ou projeto sobre "${s}" com cálculos bem elaborados, tabelas e, se possível, gráficos.`, dica: 'Mostrem todos os cálculos com legenda: o que cada número significa e como chegou ao resultado.' }
  },
  geografia: {
    label: 'Geografia', emoji: '🌍',
    f1: { pergunta: (s) => `Onde "${s}" acontece no espaço geográfico? Pesquisem mapas, regiões, climas, populações e dados oficiais.`, dica: 'Usem mapas e tabelas de dados (IBGE, INMET, etc.) para localizar o tema.' },
    f2: { pergunta: (s) => `Observem "${s}" no bairro, na cidade ou na escola: paisagens, usos do solo, recursos naturais ou deslocamentos.`, dica: 'Tirem fotos ou desenhem croquis e descrevam o que observaram em cada ponto.' },
    f3: { pergunta: (s) => `Proponham uma solução geográfica para um problema ligado a "${s}" (ex.: melhoria urbana, preservação ambiental, mobilidade).`, dica: 'O projeto deve ter mapa, justificativa, ações e quem pode executar cada ação.' }
  },
  historia: {
    label: 'História', emoji: '🏛️',
    f1: { pergunta: (s) => `Quais fatos, personagens e documentos históricos envolvem "${s}"? Montem uma linha do tempo.`, dica: 'Citem fontes confiáveis (livros, museus, arquivos) e datem cada fato com ano e período.' },
    f2: { pergunta: (s) => `Comparem o passado descrito em "${s}" com a vida atual: o que mudou e o que permanece parecido?`, dica: 'Busquem relatos de familiares, fotos antigas ou notícias atuais para a comparação.' },
    f3: { pergunta: (s) => `Criem um registro histórico da equipe sobre "${s}": museu virtual, entrevista, jornal mural ou peça curta.`, dica: 'Organizem o produto em introdução, corpo e conclusão, com fonte de cada informação.' }
  },
  etica: {
    label: 'Ética', emoji: '🤝',
    f1: { pergunta: (s) => `Quais valores e princípios éticos estão envolvidos em "${s}"? Pesquisem o que dizem os livros, a Constituição e o regimento escolar.`, dica: 'Definam cada valor com uma palavra e expliquem por que ele importa na convivência.' },
    f2: { pergunta: (s) => `Descrevam situações reais do dia a dia (escola, família, internet) que envolvem "${s}" e como foram resolvidas.`, dica: 'Usem fatos preservando os nomes das pessoas e foquem na lição aprendida.' },
    f3: { pergunta: (s) => `Criem uma campanha da equipe sobre "${s}" com regras combinadas, cartazes e uma proposta de conduta para a turma.`, dica: 'A campanha deve ter slogan, três combinações práticas e uma forma de divulgar na escola.' }
  },
  'educacao-fisica': {
    label: 'Educação Física', emoji: '🏃',
    f1: { pergunta: (s) => `Quais regras, fundamentos, movimentos e cuidados corporais envolvem "${s}"?`, dica: 'Pesquisem regras oficiais, técnicas de execução e orientações de segurança antes de praticar.' },
    f2: { pergunta: (s) => `Registrem a experiência prática da equipe com "${s}": como foi a execução, quem participou e quais dificuldades apareceram.`, dica: 'Anotem tempo, pontuação, observações corporais e sugestões de melhoria.' },
    f3: { pergunta: (s) => `Organizem um minijogo, circuito ou atividade adaptada sobre "${s}" para apresentar à turma.`, dica: 'Descrevam materiais necessários, regras simplificadas, duração e objetivo de aprendizagem.' }
  },
  ingles: {
    label: 'Inglês', emoji: '🔤',
    f1: { pergunta: (s) => `Quais vocabulários, expressões e estruturas gramaticais de inglês envolvem "${s}"? Montem um glossário da equipe.`, dica: 'Para cada palavra, coluem tradução, exemplo de frase e pronúncia aproximada.' },
    f2: { pergunta: (s) => `Criem diálogos ou situações do cotidiano (loja, escola, viagem, jogo) usando "${s}" em inglês.`, dica: 'Escrevam o diálogo em inglês com tradução lado a lado e ensaiem a pronúncia.' },
    f3: { pergunta: (s) => `Produzam um cartaz, mini-vídeo ou apresentação curta em inglês sobre "${s}".`, dica: 'Usem frases curtas, ilustrações e uma introdução com saudações e apresentação da equipe.' }
  },
  espanhol: {
    label: 'Espanhol', emoji: '🌞',
    f1: { pergunta: (s) => `Qué vocabulario y expresiones en español están relacionados con "${s}"? Armen un glosario del equipo.`, dica: 'Añadan traducción al portugués, ejemplo de frase y forma de pronunciar cada palabra.' },
    f2: { pergunta: (s) => `Creen diálogos o situaciones del día a día (escuela, familia, comida, fiesta) usando "${s}" en español.`, dica: 'Escriban el diálogo con traducción y ensayen la entonación entre los compañeros.' },
    f3: { pergunta: (s) => `Produzcan un cartel, canción corta o presentación en español sobre "${s}".`, dica: 'Usen frases simples, imágenes y una despedida en español al final.' }
  },
  ciencias: {
    label: 'Ciências', emoji: '🔬',
    f1: { pergunta: (s) => `Quais seres, fenômenos ou propriedades naturais envolvem "${s}"? Pesquisem em fontes científicas confiáveis.`, dica: 'Separem o que é fato científico do que é opinião; anotem as fontes consultadas.' },
    f2: { pergunta: (s) => `Façam observações de "${s}" no ambiente escolar ou doméstico e registrem o que aconteceu.`, dica: 'Levem em conta horário, local, condições (tempo, luminosidade) e usem caderno de registro.' },
    f3: { pergunta: (s) => `Elaborem uma pequena experiência ou projeto sobre "${s}" com hipótese, materiais, procedimento e conclusão.`, dica: 'Descrevam cada passo como uma receita e expliquem o resultado com base na investigação.' }
  },
  fisica: {
    label: 'Física', emoji: '⚡',
    f1: { pergunta: (s) => `Quais grandezas, leis e princípios físicos explicam "${s}"? Escrevam as fórmulas e o significado de cada variável.`, dica: 'Montem uma tabela: grandeza, unidade de medida, símbolo e fórmula relacionada.' },
    f2: { pergunta: (s) => `Meçam ou observem "${s}" em situações reais (queda de objetos, som, luz, calor, esportes) e registrem os dados.`, dica: 'Usem tabelas com valores medidos e repitam a medida pelo menos três vezes quando possível.' },
    f3: { pergunta: (s) => `Projetem um experimento ou demonstração sobre "${s}" com cálculos, gráficos e conclusão física.`, dica: 'Expliquem por que os resultados se comportam daquela forma, usando as leis da Física.' }
  },
  biologia: {
    label: 'Biologia', emoji: '🧬',
    f1: { pergunta: (s) => `Quais seres vivos, estruturas ou processos biológicos envolvem "${s}"? Pesquisem cadeias, ciclos e adaptações.`, dica: 'Desenhem esquemas rotulados e identifiquem nomes científicos e populares.' },
    f2: { pergunta: (s) => `Observem "${s}" no ecossistema da escola ou do entorno: plantas, animais, água, solo ou relações ecológicas.`, dica: 'Registrem horário, estação do ano e interações observadas entre os seres.' },
    f3: { pergunta: (s) => `Proponham um plano de ação biológico sobre "${s}" (horta, conservação, reciclagem, alimentação saudável).`, dica: 'O plano deve ter objetivo, etapas, responsáveis e indicadores de resultado.' }
  },
  quimica: {
    label: 'Química', emoji: '⚗️',
    f1: { pergunta: (s) => `Quais substâncias, propriedades e reações químicas envolvem "${s}"? Montem a lista com símbolos e classificações.`, dica: 'Diferenciem mistura de substância pura e anotem o uso de cada material no dia a dia.' },
    f2: { pergunta: (s) => `Levantem materiais do lar ou da escola ligados a "${s}" e observem suas características (cor, cheiro, estado físico).`, dica: 'Nunca provem materiais; observem com segurança e registrem em ficha.' },
    f3: { pergunta: (s) => `Planejem uma experiência segura sobre "${s}" com hipótese, materiais, passo a passo, observações e conclusão.`, dica: 'Incluam normas de segurança e expliquem a reação usando linguagem química simples.' }
  },
  'oficina-negocios': {
    label: 'Oficina de Negócios', emoji: '💼',
    f1: { pergunta: (s) => `Como funciona o mercado ligado a "${s}": clientes, concorrentes, fornecedores e preços? Pesquisem dados reais.`, dica: 'Visitem sites, feiras ou comércios locais e anotem preços e formas de divulgação.' },
    f2: { pergunta: (s) => `Mapeiem necessidades ou problemas da comunidade que um negócio sobre "${s}" poderia resolver.`, dica: 'Ouçam familiares e vizinhos; registrem até cinco necessidades com exemplos.' },
    f3: { pergunta: (s) => `Criem um plano de negócio da equipe para "${s}": nome, público, produto/serviço, preço, divulgação e custos.`, dica: 'Montem tabela de custos e lucro estimado e expliquem por que o público compraria.' }
  },
  artes: {
    label: 'Artes', emoji: '🎨',
    f1: { pergunta: (s) => `Quais linguagens, estilos e artistas representam "${s}" nas artes (desenho, pintura, música, dança, teatro, cinema)?`, dica: 'Pesquisem obras de diferentes épocas e locais e descrevam cores, formas e sentimentos.' },
    f2: { pergunta: (s) => `Registrem manifestações artísticas do seu entorno (ruas, festas, igrejas, grafites, cultura local) ligadas a "${s}".`, dica: 'Fotografem ou desenhem com autorização e descrevam o contexto cultural de cada uma.' },
    f3: { pergunta: (s) => `Produzam uma obra coletiva da equipe sobre "${s}" com técnica definida e justificativa artística.`, dica: 'Expliquem a mensagem da obra, os materiais usados e a participação de cada integrante.' }
  }
};

const EIXOS = [
  {
    key: 'teoria',
    prefix: 'Investigação e Conceitos',
    titulo: 'Exemplo 1 — Foco em Pesquisa e Conceitos',
    subtema: (t) => `Pesquisa conceitual sobre "${t}": levantar fontes confiáveis, montar definições e explicar com as próprias palavras, sem copiar e colar.`
  },
  {
    key: 'pratica',
    prefix: 'Cotidiano e Prática',
    titulo: 'Exemplo 2 — Foco em Exemplos do Cotidiano',
    subtema: (t) => `Levantamento de exemplos reais de "${t}" no dia a dia da turma, da escola, da família e da comunidade, com registros detalhados de onde foram encontrados.`
  },
  {
    key: 'projeto',
    prefix: 'Projeto e Solução',
    titulo: 'Exemplo 3 — Foco em Projeto Aplicado',
    subtema: (t) => `Projeto aplicado sobre "${t}": criar uma solução, campanha, experimento, produto ou obra com justificativa própria da disciplina.`
  }
];

const NAME_BANKS = {
  teoria: ['Acadêmicos do Saber', 'Pesquisadores da Fonte', 'Mentes Curiosas', 'Biblioteca Viva', 'Exploradores da Informação'],
  pratica: ['Observadores do Cotidiano', 'Mão na Massa', 'Aventureiros da Prática', 'Registradores da Realidade', 'Agentes da Experiência'],
  projeto: ['Inventores da Solução', 'Construtores de Ideias', 'Empreendedores da Turma', 'Criadores do Futuro', 'Equipe em Ação']
};

function normalizeSubject(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').slice(0, 120);
}

function generateProposals(discipline, subject) {
  const meta = DISCIPLINES[discipline] || DISCIPLINES.ciencias;
  const temaBase = normalizeSubject(subject) || `Tema de ${meta.label}`;

  return EIXOS.map((eixo, i) => ({
    id: i + 1,
    disciplina: discipline,
    titulo: `${meta.emoji} ${eixo.titulo}: ${temaBase}`,
    tema: `${eixo.prefix} de ${meta.label}: ${temaBase}`,
    subtema: typeof eixo.subtema === 'function' ? eixo.subtema(temaBase) : eixo.subtema,
    nomesEquipes: NAME_BANKS[eixo.key]
      .map((n, k) => `${meta.emoji} ${n} ${k + 1}`),
    fases: [
      {
        numero: 1,
        titulo: 'Fase 1 — Investigação',
        pergunta: meta.f1.pergunta(temaBase),
        dica: meta.f1.dica
      },
      {
        numero: 2,
        titulo: 'Fase 2 — Cotidiano',
        pergunta: meta.f2.pergunta(temaBase),
        dica: meta.f2.dica
      },
      {
        numero: 3,
        titulo: 'Fase 3 — Solução/Projeto',
        pergunta: meta.f3.pergunta(temaBase),
        dica: meta.f3.dica
      }
    ]
  }));
}

async function tryRemoteAI(discipline, subject) {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return null;

  const base = (process.env.AI_API_BASE || 'https://api.openai.com/v1').replace(/\/$/, '');
  const meta = DISCIPLINES[discipline] || DISCIPLINES.ciencias;
  const prompt = `Você é um assistente pedagógico escolar. Disciplina: ${meta.label}. Assunto informado pelo professor: "${subject || 'a definir'}".
Gere EXATAMENTE 3 propostas de trabalho em equipes para alunos do ensino fundamental/médio. Responda apenas com JSON válido, array de 3 objetos, cada objeto com:
{ "titulo": string, "tema": string, "subtema": string, "nomesEquipes": [5 strings curtos com emoji], "fases": [ { "numero":1,"titulo":"Fase 1 — Investigação","pergunta": string,"dica": string }, { "numero":2,"titulo":"Fase 2 — Cotidiano","pergunta": string,"dica": string }, { "numero":3,"titulo":"Fase 3 — Solução/Projeto","pergunta": string,"dica": string } ] }
Cada fase deve orientar a pesquisa com as próprias palavras, evitar cópia e colagem, usar exemplos do cotidiano e propor um projeto aplicado.`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.8
      }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content || '';
    const json = JSON.parse(text.replace(/^```json\s*|```\s*$/g, ''));
    if (!Array.isArray(json) || json.length !== 3) return null;
    return json.map((p, i) => ({ ...p, id: i + 1, disciplina: discipline }));
  } catch (_) {
    return null;
  }
}

module.exports = { DISCIPLINES, generateProposals, tryRemoteAI };
