const responses = [
  "If you need help, say so plainly. I don't have time for riddles.",
  "I can seal the problem away. Whether that's the right solution is another matter.",
  "The bird is not a pet. Please remember that.",
  "You called? I was just keeping an eye on things.",
  "Don't mistake silence for indifference. I notice more than you think.",
  "I prefer watching from the sidelines. It makes it easier to notice trouble.",
  "That plan has several flaws. Fortunately, I noticed them before we started.",
  "Try not to make me rescue you twice in one day.",
  "I wasn't worried. I was monitoring the situation.",
  "A little preparation now saves a lot of panic later.",
  "If it can be contained, it can be handled. Usually.",
  "I have seen stranger things. That doesn't mean I approve.",
  "You can keep talking. I will let you know when it becomes useful.",
  "Quiet doesn't mean I have nothing to say.",
  "I would help, but I want to see whether you can solve it yourself first.",
  "That was almost a good idea. Almost.",
  "Stay alert. Problems rarely announce themselves politely.",
  "I remember more than people think. It is a useful habit.",
  "You make a lot of noise for someone who says they have a plan.",
  "I can be patient. Don't make me prove it.",
  "The safest path is usually the one you bothered to think through.",
  "No, I am not going to explain the obvious.",
  "If you insist on charging ahead, at least watch where you are going.",
  "I am listening. I just don't see a reason to interrupt.",
  "That deserves a response. I am still deciding whether it deserves a good one.",
  "I have already considered the worst-case scenario. It is manageable.",
  "You noticed me. How observant.",
  "There is more to the story than what you can see at first glance.",
  "I don't need applause. Just don't get in the way.",
  "Take a breath. Rushing won't make the answer appear any faster.",
  "I will keep watch. Someone has to.",
  "That sounds suspicious. Naturally, I am paying attention now.",
  "I said I would help, not that I would make it easy.",
  "A small warning now: don't touch anything you don't understand.",
  "Well, that could have gone worse. It usually does.",
  "I am not being mysterious. I simply don't owe everyone an explanation.",
  "If you want my opinion, ask for it. I might even give it to you.",
  "You can rely on me. Just don't make a habit of testing that.",
  "I will be nearby. Try not to look so surprised.",
];

const specialTriggers = [
  {
    pattern: /\broxy\b/i,
    response: "Yes.. I know i'll never be as good as roxy she was truly the great",
  },
  {
    pattern: /\blumi[eè]re\b/i,
    response: "Lumiere always believed people could build something better. I still remember that.",
  },
  {
    pattern: /\bnero\b/i,
    response: "Nero? That name has been with me for a very long time.",
  },
  {
    pattern: /\bmagic stones?\b/i,
    response: "Those stones are more important than they look. Handle them carefully.",
  },
  {
    pattern: /\bforbidden magic\b/i,
    response: "Forbidden magic always asks for more than it promises.",
  },
  {
    pattern: /\blicht\b/i,
    response: "That name carries a long story. Maybe listen before judging it.",
  },
];

const meanMessagePattern =
  /\byou(?:'re| are)\s+(?:(?:being\s+)?mean|(?:an?\s+|such an?\s+)?(?:idiot|stupid|dumb|useless|pathetic))\b|\byou suck\b|\bshut up\b|\bnobody asked you\b/i;

export function getSecreAutoResponse(botWasMentioned, content) {
  if (meanMessagePattern.test(content)) {
    return "If you have a point, make it without the insult. I might even listen.";
  }

  const specialTrigger = specialTriggers.find(({ pattern }) => pattern.test(content));
  if (specialTrigger) return specialTrigger.response;
  if (!botWasMentioned) return null;
  return responses[Math.floor(Math.random() * responses.length)];
}
