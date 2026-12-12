import json,sys,os
D=os.path.dirname(os.path.abspath(__file__))
eng=open(os.path.join(D,'engine.js')).read(); tpl=open(os.path.join(D,'template.html')).read()
T={
 'A':dict(title='빅뱅 시뮬레이터 시안 A 딥필드 관측',
   search='3D 빅뱅 우주 진화 시뮬레이터의 시안 A. 우주 나이 타임라인을 움직이며 플라즈마, 우주배경복사, 첫 별, 은하 형성을 보고 은하와 블랙홀 가까이 날아가 본다. 허블·제임스웹 사진첩처럼 우주가 화면을 채우는 조용한 관측 화면. 빅뱅, 우주의 역사, 우주 종말 시나리오.',
   fonts='https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@600;700&display=swap',
   voice='조용하고 사진적인 관측 기록 — 우주가 말하게 두고 글자는 물러난다',
   colour='검정 바탕, 별빛 흰색, 얼음빛 파랑 강조, 노을빛 금색 보조 / Noto Serif KR 숫자·제목 + Noto Sans KR 본문',
   graph='', cfg=dict(theme='A',stars=70000,gas=26000,gasBright=0.22,gasColor=[0.35,0.42,0.75],starSize=0.8,sprite=0.8,wire=0.0,cmbNow=0.06,bhBright=1.7,autoRotate=True,bloom=dict(strength=0.9,radius=0.5,threshold=0.3,bhMul=0.6),farA=0.28,starMax=3.5)),
 'B':dict(title='빅뱅 시뮬레이터 시안 B 관측소 HUD',
   search='3D 빅뱅 우주 진화 시뮬레이터의 시안 B. 우주 나이, 온도, 적색편이, 크기를 관제 화면처럼 읽으며 우주 거미줄 거대 구조와 블랙홀을 관찰한다. 시대 눈금이 붙은 타임라인과 별 탄생률 그래프가 있는 천문대 HUD 스타일. 빅뱅, 코스믹 웹, 우주 종말 시나리오.',
   fonts='https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&family=IBM+Plex+Mono:wght@500&display=swap',
   voice='정밀하고 차분한 천문대 관제실 — 숫자를 정확히 읽어 주는 계기판',
   colour='깊은 청흑색, 청록 계기선, 필라멘트의 보라빛 파랑, 산호색 경고 / IBM Plex Sans KR + IBM Plex Mono 숫자',
   graph='checked', cfg=dict(theme='B',stars=80000,gas=70000,gasBright=0.13,gasColor=[0.38,0.45,1.0],gasSize=1.0,starSize=1.0,sprite=0.7,wire=0.07,cmbNow=0.13,bhBright=1.6,autoRotate=True,bloom=dict(strength=0.9,radius=0.6,threshold=0.38,bhMul=0.55),farA=0.3,starMax=4)),
 'C':dict(title='빅뱅 시뮬레이터 시안 C 우주 탐험대',
   search='3D 빅뱅 우주 진화 시뮬레이터의 시안 C. 시대 카드와 큰 버튼으로 빅뱅부터 지금까지 따라가고, 탐험 투어가 첫 별, 은하, 블랙홀로 카메라를 데려간다. 교실 화면에 띄우기 좋은 둥근 카드와 노란 강조색의 탐험 앱 스타일. 빅뱅, 우주의 역사, 우주 종말 시나리오.',
   fonts='https://fonts.googleapis.com/css2?family=Jua&family=Gowun+Dodum&display=swap',
   voice='다정한 탐험 안내자 — 교실 앞 화면에서 함께 읽기 좋은 크고 쉬운 말',
   colour='밤하늘 남색 카드, 별빛 노랑 강조, 산호색 재생 버튼 / Jua 제목 + Gowun Dodum 본문',
   graph='', cfg=dict(theme='C',viewOffset=0.1,stars=80000,gas=45000,gasObs=0.07,gasBright=0.3,gasColor=[0.4,0.45,0.95],starSize=1.0,sprite=0.55,wire=0,rim=0.9,rimPow=5,cmbNow=0.1,bhBright=1.25,autoRotate=True,bloom=dict(strength=0.5,radius=0.45,threshold=0.55,bhMul=0.8),farA=0.17,starMax=3.5)),
}
for k,v in T.items():
  h=tpl.replace('{{TITLE}}',v['title']).replace('{{SEARCH}}',v['search']).replace('{{FONTS}}',v['fonts']).replace('{{VOICE}}',v['voice']).replace('{{COLOUR}}',v['colour']).replace('{{THEME}}',k).replace('{{GRAPH_ON}}',v['graph']).replace('{{THEME_CSS}}',open(os.path.join(D,'theme%s.css'%k)).read()).replace('{{CFG}}',json.dumps(v['cfg'])).replace('{{ENGINE}}',eng)
  open(os.path.join(D,'..','index.html') if k=='C' else os.path.join(D,'bigbang_%s.html'%k),'w').write(h)
print('built')
