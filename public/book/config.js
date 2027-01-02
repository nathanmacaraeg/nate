// Both Supabase values are public by design. Never put a "secret" or "service_role" key here.
window.BOOK={
 name:'Chris Construction',
 // Shown publicly at the bottom of the client page.
 email:'chrisatienza31@gmail.com',
 url:'https://jgrsiwqmlgnqwqsyheax.supabase.co',
 key:'sb_publishable_4__KMgmOch4xHjHetIOhgg_1YhyZez-',
 // Choices for "How did you hear about me?"
 sources:['Google','Facebook','Instagram','TikTok','Friend or family','Saw your work nearby','Hired you before','Other'],
 // Working hours on a 24-hour clock: 9 am to 3 pm.
 day:[9,15],
 // Suggested hours for each task, filled in for clients. They can change them. Unlisted tasks use 2.
 hours:{
  carpentry:{Framing:6,Doors:2,Windows:3,'Trim and baseboards':4,Cabinets:6,Shelving:2,'Decks and stairs':6,Drywall:5},
  masonry:{Brickwork:6,'Block walls':6,Stonework:6,'Concrete slab':6,'Chimney repair':4,Repointing:4,'Patio and walkway':6,'Retaining wall':6},
  plumbing:{'Leak repair':1.5,'Taps and sinks':1.5,Toilets:2,'Shower and bath':5,'Water heater':3,Drains:1.5,'Pipe work':4,'Appliance hookup':1},
  electrical:{Outlets:1,'Switches and dimmers':1,'Light fixtures':1.5,'Ceiling fan':2,'Panel upgrade':6,'New wiring':6,'EV charger':4,'Smoke detectors':1}
 },
 // Homepage. Edit the words here.
 person:{
  name:'Chris Atienza',
  role:'Licensed carpenter with more than 15 years of experience',
  about:['I am a licensed carpenter with more than 15 years in the trade. I completed formal carpentry schooling, and I bring that training to every job, from a single door to the trim in a whole house.',
   'When you book, you deal with me directly. Send photos of the job, tell me what you have in mind, and we’ll agree on the price and the day together.'],
  values:[['Careful work','Joints that meet, lines that run straight, and details done properly the first time.'],
   ['Respect for your home','Floors and stairs are covered while I work.'],
   ['Clear pricing','Every job is priced by quote, so you know the cost before you agree.'],
   ['Direct contact','Your questions come straight to me, by chat or email.']]
 },
 // Every project photo fades through the top of the homepage. These go first, in this order; the rest follow.
 hero:['wall-panels','patio-fireplace','trim-built-ins','firewood-front','stair-baseboard','trim-feature-wall','patio-ceiling','trim-stairway','firewood-angle','landing-baseboard','stair-nosing','stair-corner'],
 // Each project links to booking the same kind of job. trade and task must match the names used on the booking page.
 projects:[{
  title:'Full house trim work',place:'Mississauga',trade:'carpentry',task:'Trim and baseboards',button:'Click here to book trim work',
  photos:[
   {src:'work/stair-baseboard.webp',w:1400,h:788,alt:'Bevelled baseboard turning from a staircase onto a landing'},
   {src:'work/wall-panels.webp',w:1055,h:1400,alt:'Panel moulding laid out across a tall stairway wall'},
   {src:'work/landing-baseboard.webp',w:1400,h:1054,alt:'Tall baseboard mitred where a stair run meets the landing'},
   {src:'work/stair-nosing.webp',w:1400,h:1054,alt:'Trim cut to step down over the edge of an oak tread'},
   {src:'work/stair-corner.webp',w:1055,h:1400,alt:'Trim wrapped around an outside corner and down to the floor'},
   {src:'work/stairs.webp',video:'work/stairs.mp4',w:1024,h:576,alt:'Video walking up the staircase trim'}]
 },{
  title:'Firewood storage',place:'Caledon',trade:'carpentry',task:'Framing',button:'Click here to book framing work',
  photos:[
   {src:'work/firewood-front.webp',w:1400,h:788,alt:'Three-bay timber firewood shelter with slatted walls, from the front'},
   {src:'work/firewood-angle.webp',w:1400,h:788,alt:'The same shelter from the side, showing the sloped roof on timber posts'}]
 },{
  // Add the city in place when you have it.
  title:'Covered patio and framing',place:'',trade:'carpentry',task:'Framing',button:'Click here to book framing work',
  photos:[
   {src:'work/patio-fireplace.webp',w:1400,h:1054,alt:'Covered patio with a cedar plank ceiling, a cedar-framed TV recess and a stone fireplace'},
   {src:'work/patio-ceiling.webp',w:1400,h:1213,alt:'Cedar plank ceiling and square posts on the covered patio, looking out to the garden'}]
 },{
  title:'Trim and framing',place:'',trade:'carpentry',task:'Trim and baseboards',button:'Click here to book trim work',
  photos:[
   {src:'work/trim-built-ins.webp',w:1055,h:1400,alt:'Built-in shelving around a fireplace under a coffered ceiling'},
   {src:'work/trim-feature-wall.webp',w:1055,h:1400,alt:'Geometric trim feature wall and beamed ceiling'},
   {src:'work/trim-stairway.webp',w:1055,h:1400,alt:'White wall paneling and chair rail following a staircase down'}]
 }]
};
