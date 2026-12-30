import type { SpiritualityTradition } from '@core-planner/shared-types';

export interface DailyPassageItem {
  reference: string;
  passage: string;
  prompt: string;
}

export const PASSAGES_BY_TRADITION: Record<SpiritualityTradition, DailyPassageItem[]> = {
  christian: [
    {
      reference: 'Provérbios 16:3',
      passage:
        'Consagre ao Senhor tudo o que você faz, e os seus planos serão bem-sucedidos.',
      prompt: 'Qual projeto ou decisão de hoje você quer entregar com mais confiança?',
    },
    {
      reference: 'Filipenses 4:13',
      passage: 'Tudo posso naquele que me fortalece.',
      prompt:
        'Em qual desafio atual você precisa lembrar que não está caminhando sozinho?',
    },
    {
      reference: 'Salmos 23:1',
      passage: 'O Senhor é o meu pastor; de nada terei falta.',
      prompt: 'O que hoje pode ser solto da ansiedade porque já está sendo cuidado?',
    },
    {
      reference: 'Lamentações 3:22-23',
      passage:
        'As misericórdias do Senhor não têm fim; renovam-se cada manhã. Grande é a tua fidelidade.',
      prompt: 'Que recomeço você agradece por receber nesta manhã?',
    },
    {
      reference: 'Isaías 41:10',
      passage:
        'Não tema, pois estou com você; não tenha medo, pois sou o seu Deus. Eu o fortalecerei e o ajudarei.',
      prompt: 'Qual medo silencioso você quer trocar por coragem hoje?',
    },
    {
      reference: 'Mateus 6:34',
      passage:
        'Portanto, não se preocupem com o amanhã, pois o amanhã trará as suas próprias preocupações. Basta a cada dia o seu próprio mal.',
      prompt:
        'Como você pode viver este dia com presença, sem carregar o peso da semana inteira?',
    },
    {
      reference: 'Salmos 46:10',
      passage: 'Aquietai-vos e sabei que eu sou Deus.',
      prompt: 'Que pausa de silêncio você pode criar hoje no meio da rotina?',
    },
    {
      reference: 'Romanos 12:12',
      passage:
        'Alegrem-se na esperança, sejam pacientes na tribulação, perseverem na oração.',
      prompt: 'Onde a paciência fará mais diferença nas suas conversas de hoje?',
    },
    {
      reference: 'Provérbios 4:23',
      passage: 'Acima de tudo, guarde o seu coração, pois dele depende toda a sua vida.',
      prompt:
        'O que você precisa filtrar hoje para preservar a paz da sua mente e do seu coração?',
    },
    {
      reference: 'Josué 1:9',
      passage:
        'Seja forte e corajoso! Não se apavore nem desanime, pois o Senhor, o seu Deus, estará com você por onde você andar.',
      prompt: 'Qual passo adiado exige um gesto de coragem hoje?',
    },
    {
      reference: 'Salmos 118:24',
      passage: 'Este é o dia que o Senhor fez; alegremo-nos e regozijemo-nos nele.',
      prompt: 'Por quais três detalhes simples deste dia você pode agradecer agora?',
    },
    {
      reference: 'Colossenses 3:23',
      passage:
        'Tudo o que fizerem, façam de todo o coração, como para o Senhor, e não para os homens.',
      prompt: 'Em qual tarefa de hoje você pode colocar excelência e propósito?',
    },
    {
      reference: 'Tiago 1:5',
      passage:
        'Se algum de vocês tem falta de sabedoria, peça-a a Deus, que a todos dá livremente.',
      prompt: 'Em qual assunto você precisa de discernimento antes de agir?',
    },
    {
      reference: '1 Coríntios 16:14',
      passage: 'Façam tudo com amor.',
      prompt:
        'Para quem você pode oferecer um gesto sincero de cuidado ou gentileza hoje?',
    },
    {
      reference: 'Salmos 37:5',
      passage: 'Entregue o seu caminho ao Senhor; confie nele, e ele agirá.',
      prompt: 'O que está fora do seu controle hoje e precisa ser confiado?',
    },
  ],
  islamic: [
    {
      reference: 'Alcorão 94:5-6',
      passage: 'Em verdade, com a dificuldade vem a facilidade.',
      prompt: 'Que aprendizado ou alívio pode estar nascendo dentro do desafio atual?',
    },
    {
      reference: 'Alcorão 2:286',
      passage: 'Deus não impõe a nenhuma alma carga superior às suas forças.',
      prompt: 'Que força interior você já provou ter em momentos anteriores?',
    },
    {
      reference: 'Alcorão 13:28',
      passage:
        'Em verdade, é na lembrança de Deus que os corações encontram tranquilidade.',
      prompt: 'Como você pode trazer mais serenidade e gratidão para o seu ritmo hoje?',
    },
    {
      reference: 'Alcorão 14:7',
      passage: 'Se fordes gratos, certamente vos acrescentarei ainda mais.',
      prompt: 'Quais bênçãos presentes na sua vida merecem reconhecimento hoje?',
    },
    {
      reference: 'Alcorão 3:159',
      passage: 'Quando tomares uma decisão, confia em Deus.',
      prompt: 'Qual decisão prática precisa de firmeza e confiança hoje?',
    },
    {
      reference: 'Alcorão 2:153',
      passage:
        'Buscai auxílio na paciência e na oração; em verdade, Deus está com os pacientes.',
      prompt: 'Em qual situação de hoje a paciência será a sua melhor resposta?',
    },
    {
      reference: 'Alcorão 65:3',
      passage: 'Aquele que confia em Deus, Ele lhe bastará.',
      prompt: 'O que você pode fazer com dedicação hoje, deixando o resultado em paz?',
    },
    {
      reference: 'Alcorão 16:90',
      passage: 'Em verdade, Deus ordena a justiça, a benevolência e a generosidade.',
      prompt: 'Como você pode praticar justiça e bondade nas suas relações hoje?',
    },
    {
      reference: 'Alcorão 39:53',
      passage: 'Não desespereis da misericórdia de Deus.',
      prompt: 'Onde você precisa renovar a esperança e seguir em frente sem culpa?',
    },
    {
      reference: 'Alcorão 29:69',
      passage:
        'Aqueles que se esforçam por Nossa causa, certamente os guiaremos pelos Nossos caminhos.',
      prompt: 'Qual esforço sincero você quer dedicar ao que realmente importa hoje?',
    },
  ],
  jewish: [
    {
      reference: 'Pirkei Avot 2:16',
      passage:
        'Não cabe a você concluir toda a obra, mas tampouco é livre para desistir dela.',
      prompt: 'Qual pequena parte da sua obra você pode avançar com constância hoje?',
    },
    {
      reference: 'Salmos 118:24',
      passage: 'Este é o dia que o Eterno fez; alegremo-nos e regozijemo-nos nele.',
      prompt: 'Que motivo de alegria genuína você escolhe celebrar hoje?',
    },
    {
      reference: 'Pirkei Avot 4:1',
      passage: 'Quem é rico? Aquele que se alegra com a sua própria porção.',
      prompt: 'O que você já possui hoje que traz suficiência e paz?',
    },
    {
      reference: 'Pirkei Avot 1:14',
      passage: 'Se eu não for por mim, quem será? E se não for agora, quando?',
      prompt: 'Qual atitude de responsabilidade pessoal você não quer mais adiar?',
    },
    {
      reference: 'Provérbios 3:5-6',
      passage:
        'Confia no Eterno de todo o teu coração e não te estribes apenas no teu entendimento.',
      prompt: 'Onde você precisa equilibrar planejamento com humildade?',
    },
    {
      reference: 'Pirkei Avot 2:4',
      passage: 'Não julgue o seu próximo até chegar ao lugar dele.',
      prompt: 'Com quem você pode exercitar mais escuta e empatia hoje?',
    },
    {
      reference: 'Salmos 34:14',
      passage: 'Afasta-te do mal e faz o bem; busca a paz e segue-a.',
      prompt: 'Que gesto concreto promove paz no seu ambiente hoje?',
    },
    {
      reference: 'Eclesiastes 3:1',
      passage:
        'Para tudo há um tempo determinado, e há tempo para todo propósito debaixo do céu.',
      prompt: 'O que pede ação agora e o que pede respeito ao tempo de maturação?',
    },
    {
      reference: 'Pirkei Avot 1:15',
      passage: 'Fale pouco e faça muito, e receba todas as pessoas com semblante alegre.',
      prompt: 'Como transformar uma intenção em ação simples ainda hoje?',
    },
    {
      reference: 'Salmos 90:12',
      passage: 'Ensina-nos a contar os nossos dias, para que alcancemos coração sábio.',
      prompt: 'O que tornaria este dia verdadeiramente bem vivido?',
    },
  ],
  buddhist: [
    {
      reference: 'Dhammapada 1',
      passage:
        'A mente precede todas as ações; quando agimos com clareza, a paz nos acompanha.',
      prompt: 'Qual estado mental você escolhe cultivar antes de iniciar suas tarefas?',
    },
    {
      reference: 'Dhammapada 183',
      passage:
        'Evitar o mal, cultivar o bem e purificar a própria mente é o caminho da serenidade.',
      prompt: 'Que hábito mental desgastante você pode observar e deixar ir hoje?',
    },
    {
      reference: 'Dhammapada 223',
      passage: 'Vença a raiva com a calma; vença a dureza com a gentileza.',
      prompt: 'Como responder com serenidade caso surja algum atrito hoje?',
    },
    {
      reference: 'Thich Nhat Hanh',
      passage:
        'O momento presente está cheio de alegria e felicidade; se você estiver atento, verá.',
      prompt: 'Em qual atividade comum de hoje você pode praticar atenção plena?',
    },
    {
      reference: 'Dhammapada 103',
      passage: 'Maior do que vencer mil batalhas é conquistar a si mesmo.',
      prompt: 'Qual pequeno domínio próprio hoje trará orgulho silencioso no fim do dia?',
    },
    {
      reference: 'Sutta Nipata',
      passage:
        'Assim como uma mãe protege seu filho, cultive um coração ilimitado de compaixão.',
      prompt: 'Como você pode ser mais gentil consigo mesmo e com os outros hoje?',
    },
    {
      reference: 'Dhammapada 122',
      passage:
        'Gota a gota o vaso se enche; assim também o sábio acumula o bem pouco a pouco.',
      prompt: 'Qual pequena ação boa você pode repetir hoje sem pressa?',
    },
    {
      reference: 'Dhammapada 204',
      passage: 'A saúde é o maior ganho; o contentamento é a maior riqueza.',
      prompt: 'O que traz contentamento real para você neste momento?',
    },
    {
      reference: 'Dhammapada 80',
      passage: 'Os sábios moldam a si mesmos com atenção e disciplina serena.',
      prompt: 'Que ajuste gentil na sua rotina de hoje melhora seu equilíbrio?',
    },
    {
      reference: 'Dhammapada 282',
      passage: 'Da meditação nasce a sabedoria; da falta dela nasce a distração.',
      prompt:
        'Reserve 3 minutos de respiração consciente hoje: o que você quer observar?',
    },
  ],
  spiritist: [
    {
      reference: 'O Evangelho Segundo o Espiritismo',
      passage:
        'Fora da caridade não há salvação; a benevolência diária transforma o caminho.',
      prompt: 'Que gesto discreto de benevolência você pode oferecer hoje?',
    },
    {
      reference: 'O Livro dos Espíritos',
      passage:
        'O trabalho útil e o esforço constante são instrumentos de progresso moral.',
      prompt: 'Como o seu trabalho de hoje pode servir de forma mais útil e consciente?',
    },
    {
      reference: 'O Evangelho Segundo o Espiritismo — Cap. 9',
      passage: 'A paciência também é uma caridade e demonstra força de espírito.',
      prompt: 'Onde a mansidão e a paciência vão proteger sua harmonia hoje?',
    },
    {
      reference: 'O Evangelho Segundo o Espiritismo — Cap. 17',
      passage:
        'Reconhece-se o verdadeiro homem de bem pelo esforço que emprega em domar suas más inclinações.',
      prompt: 'Qual tendência pessoal você quer vigiar e aprimorar hoje?',
    },
    {
      reference: 'O Livro dos Espíritos — Q. 919',
      passage: 'O conhecimento de si mesmo é a chave do progresso individual.',
      prompt: 'O que o dia de ontem te ensinou sobre você mesmo?',
    },
    {
      reference: 'Emmanuel — Fonte Viva',
      passage:
        'A prece sincera acalma o coração e ilumina o entendimento para as tarefas do dia.',
      prompt: 'Qual pensamento elevado você quer manter firme ao longo deste dia?',
    },
    {
      reference: 'O Evangelho Segundo o Espiritismo — Cap. 10',
      passage: 'Perdoar é libertar o próprio coração do peso do ressentimento.',
      prompt:
        'Existe alguma mágoa pequena que você pode soltar hoje para seguir mais leve?',
    },
    {
      reference: 'André Luiz — Agenda Cristã',
      passage:
        'Comece o dia com boa vontade; o bem que semeamos retorna em paz interior.',
      prompt: 'Qual boa semente você deseja plantar nas suas palavras e atitudes hoje?',
    },
    {
      reference: 'O Evangelho Segundo o Espiritismo — Cap. 5',
      passage:
        'As provações aceitas com serenidade fortalecem o caráter e ampliam a visão.',
      prompt: 'Como encarar com mais maturidade um obstáculo que está à sua frente?',
    },
    {
      reference: 'Joanna de Ângelis',
      passage:
        'A gratidão é o exercício diário que abre a alma para a alegria verdadeira.',
      prompt: 'Pelo que você agradece profundamente hoje?',
    },
  ],
  stoic: [
    {
      reference: 'Marco Aurélio — Meditações IV.3',
      passage:
        'Você tem poder sobre sua mente, não sobre eventos externos. Perceba isso e encontrará força.',
      prompt: 'Separe agora: o que depende de você hoje e o que não depende?',
    },
    {
      reference: 'Sêneca — Sobre a Brevidade da Vida',
      passage: 'Não é que temos pouco tempo, mas sim que desperdiçamos muito dele.',
      prompt: 'Qual distração você decide cortar hoje para proteger seu tempo?',
    },
    {
      reference: 'Epicteto — Enchiridion 1',
      passage:
        'Não são as coisas que nos perturbam, mas a interpretação que fazemos delas.',
      prompt: 'Qual situação recente muda de peso quando você a olha com objetividade?',
    },
    {
      reference: 'Marco Aurélio — Meditações V.20',
      passage:
        'O impedimento à ação faz avançar a ação. O que está no caminho torna-se o caminho.',
      prompt: 'Como transformar um obstáculo de hoje em treino de caráter?',
    },
    {
      reference: 'Sêneca — Cartas a Lucílio 13',
      passage: 'Sofremos muito mais na imaginação do que na realidade.',
      prompt: 'Qual preocupação antecipada você pode testar com fatos reais hoje?',
    },
    {
      reference: 'Marco Aurélio — Meditações VIII.51',
      passage:
        'Não perca mais tempo discutindo sobre o que um bom homem deve ser. Seja um.',
      prompt:
        'Qual virtude — coragem, justiça, temperança ou sabedoria — vai guiar seu dia?',
    },
    {
      reference: 'Epicteto — Discursos',
      passage:
        'Primeiro diga a si mesmo quem você quer ser; depois faça o que precisa ser feito.',
      prompt: 'Qual ação concreta de hoje está 100% alinhada à pessoa que você quer ser?',
    },
    {
      reference: 'Sêneca — Cartas a Lucílio 78',
      passage: 'A serenidade vem quando alinhamos nossas expectativas à realidade.',
      prompt: 'Que expectativa irreal você pode ajustar hoje para agir com mais clareza?',
    },
    {
      reference: 'Marco Aurélio — Meditações II.1',
      passage: 'Ao despertar, lembre-se: você nasceu para cooperar, não para se irritar.',
      prompt: 'Como manter a calma e a firmeza mesmo diante de pessoas difíceis hoje?',
    },
    {
      reference: 'Sêneca — Cartas a Lucílio 101',
      passage: 'Comece a viver agora e conte cada dia como uma vida inteira.',
      prompt: 'Se hoje fosse um resumo da sua semana, o que não poderia faltar?',
    },
  ],
  universal: [
    {
      reference: 'Presença & Clareza',
      passage:
        'Pequenos passos conscientes repetidos todos os dias constroem uma vida serena e consistente.',
      prompt: 'Qual pequeno passo consciente você vai dar hoje sem pressa?',
    },
    {
      reference: 'Gratidão Diária',
      passage: 'A gratidão pelo presente abre espaço para decisões mais calmas e sábias.',
      prompt: 'Quais três coisas simples de hoje merecem seu reconhecimento?',
    },
    {
      reference: 'Intenção do Dia',
      passage: 'Onde você coloca sua atenção hoje, ali cresce a sua energia.',
      prompt: 'O que realmente merece a sua melhor atenção nas próximas horas?',
    },
    {
      reference: 'Equilíbrio',
      passage: 'Descansar com consciência faz parte da constância, não é o oposto dela.',
      prompt: 'Como cuidar da sua energia mental e física hoje?',
    },
    {
      reference: 'Propósito',
      passage: 'Clareza vem da ação sincera, não da espera pela perfeição.',
      prompt: 'O que você pode fazer hoje de forma simples, mesmo sem estar perfeito?',
    },
    {
      reference: 'Empatia',
      passage:
        'Ouvir com atenção genuína é um dos presentes mais raros que podemos oferecer.',
      prompt: 'Com quem você pode estar mais presente hoje?',
    },
    {
      reference: 'Coragem Serena',
      passage:
        'Você não precisa ver a escada inteira; basta dar o próximo degrau com firmeza.',
      prompt: 'Qual é o próximo degrau claro diante de você hoje?',
    },
    {
      reference: 'Simplicidade',
      passage: 'Retirar o excesso devolve espaço para o que realmente importa.',
      prompt: 'O que você pode simplificar na sua agenda ou mente hoje?',
    },
    {
      reference: 'Constância',
      passage:
        'Um dia bem vivido com honestidade vale mais do que planos grandiosos adiados.',
      prompt: 'Qual compromisso com você mesmo você vai honrar hoje?',
    },
    {
      reference: 'Serenidade',
      passage:
        'Respire antes de reagir: entre o estímulo e a resposta existe a sua liberdade.',
      prompt: 'Em qual momento do dia você quer lembrar de responder com calma?',
    },
  ],
};
