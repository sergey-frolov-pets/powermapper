export const SAMPLE_TEAMS = `powermap
title Карта влияния
company Север
legend on
avatar 40
link supporter color=#1a7f37 style=solid label=сторонник
link blocker color=#cf222e style=dash label=блокер
team front "Front Office" fill=#f6f8fa stroke=#0969da
team back "Back Office" fill=#fef6e7 stroke=#bf8700
ceo [Иван Петров|Генеральный директор] role=D influence=L action=U attitude=++ gender=m team=front
cfo [Ольга Орлова|Финансовый директор] role=A influence=M action=S attitude=+ gender=f team=front
ops [Пётр Сидоров|Операционный директор] role=D influence=M action=S attitude=0 gender=m team=back
dev [Мария Ким|Руководитель разработки] role=U influence=S action=M attitude=+ gender=f team=back
hr [Анна Белова|HR-директор] role=A influence=S action=U attitude=0 gender=f team=back
ceo -> cfo
ceo -> ops
ceo -> hr
ops -> dev
cfo -supporter-> ceo label=бюджет
dev -blocker-> ops label=релиз
hr -supporter-> ceo label=найм
comms on
`;

export const SAMPLE_MIN = `powermap
title Минимум
ceo [Анна Смирнова|Генеральный директор] role=D influence=L action=U attitude=++ gender=f
cfo [Илья Ковалёв|Финансовый директор] role=A influence=M action=S attitude=+ gender=m
ceo -> cfo
cfo -supporter-> ceo label=отчёт
`;
