const assert = require('node:assert/strict');
const {fetchRows,SRC,publicRows,fetchSettings}=require('../tools/sheetsync.js');
(async()=>{
 let body='id,approved\na,yes';
 global.fetch=async u=>u.startsWith('https://docs.google.com/')?new Response('',{status:401}):new Response(body);
 assert.equal((await fetchRows(SRC.tutors)).rows[1][0],'a');
 body='key,value\na,123';
 for(const k of ['support','settings'])assert.equal((await fetchSettings(SRC[k]))[0].value,'123');
 body='tutor,stars,text,status\na,5,good,live';
 assert.equal((await publicRows('reviews'))[1][2],'good');
 for(body of ['<html>Login</html>','id,approved','id,approved\n,','key,value\nx,y'])await assert.rejects(fetchRows(SRC.tutors));
 await assert.rejects(publicRows('reviews_pending'));
 console.log('OK');
})();