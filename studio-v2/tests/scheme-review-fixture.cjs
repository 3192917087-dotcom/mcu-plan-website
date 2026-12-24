// Only for prerecorded protocol / hardware fixtures with no recorded review.
// Domain checks, invalid responses and real edits have separate tests.
module.exports = function mockReview(messages, changes={}) {
  const data=JSON.parse(messages[1].content);
  if(!data.targets || !data.functions?.length)throw Error('No draft to review');
  return JSON.stringify({coverage:data.targets.map(()=>'F1'),fixes:[],additions:[],issues:[],...changes});
};
