/* Terms, privacy and safety text. Written to match what the app actually does.
   Have someone qualified review it before launch, and bump the version in api.js and schema.sql when it changes. */
window.BWM_PAGES = function (cfg) {
  const who = cfg.operatorName || 'the students who run Bear With Me';
  const contact = cfg.supportEmail ? `Email ${cfg.supportEmail}.` : 'A contact address has not been added yet.';
  return {
    terms: ['Terms of use', [
      ['Who runs this', `Bear With Me is run by ${who}. It is not an official Baylor University service, and Baylor does not endorse or operate it.`],
      ['Who can join', 'You must be 18 or older and control a @baylor.edu or @alumni.baylor.edu email address. One account per person.'],
      ['What you agree to', 'Use your own recent photos and honest answers. Follow the community guidelines. Do not use the app to sell anything, collect information about people, or contact anyone who has not shown interest in you.'],
      ['Your content', 'You keep ownership of what you upload. You allow us to store it and show it to other members as the app describes, until you delete it.'],
      ['No background checks', 'We check only that you can open a Baylor inbox. We do not verify identity, photos or anything people say, and we do not run background checks. You are responsible for your own safety when you contact or meet someone.'],
      ['Matches are not promises', 'Scores measure how quiz answers line up. They do not predict how a relationship or friendship will go.'],
      ['Removal', 'Uploads are checked before they appear, some words and links are blocked, and several reports hide a profile until it is reviewed. We may hide or remove accounts that break these terms or put others at risk.'],
      ['No warranty', 'The app is provided as is. It may be unavailable, change or shut down. To the extent the law allows, we are not liable for what members do or for losses from using the app.'],
      ['Changes and contact', `If these terms change in a way that matters, you will be asked to agree again. ${contact}`]]],
    privacy: ['Privacy notice', [
      ['What we collect', 'Your Baylor email, first name, birthday, gender, who you want to meet, graduation date, optional major and text, photos, optional videos and voice note, quiz answers, contact handles, your choices about matches, blocks and reports, and the last day you used the app.'],
      ['Sensitive information', 'Some of this can reveal sexual orientation, religious belief or political views. Answering those questions is optional, and you only need to answer enough of the quiz to reach the minimum.'],
      ['What other members see', 'People you could match with see your first name, age, class year, photos and what you wrote or uploaded. A quiz answer is shown only if you add an explanation to it. Contact handles appear only when you are both interested. Your last name, birthday and email are not shown.'],
      ['What moderators see', 'A moderator looks at your photos, videos, voice note and written text before others can see them, again when you change a file, and if someone reports you.'],
      ['Who else can access it', 'The people who run the app can access stored data to operate it. The database, file storage, email sending and web hosting are provided by outside companies that process data for us.'],
      ['What we do not do', 'We do not sell your information, show ads or use outside tracking tools. We count sign-ups, deletions, matches and daily use as totals with no names attached.'],
      ['Your choices', 'You can edit or remove content, pause your profile, download your data or delete your account from Settings. Deleting removes your profile, files and answers. Safety reports, including the email addresses involved, and anonymous totals are kept. Copies may remain in backups for a limited time.'],
      ['Questions or requests', contact]]],
    safety: ['Safety tips', [
      ['Meet in public', 'Choose a busy place for the first meeting and arrange your own ride.'],
      ['Tell someone', 'Share who you are meeting, where and when with a friend you trust.'],
      ['Check before you go', 'A matching score says nothing about whether someone is safe or is who they say. A short video call first can help.'],
      ['Protect your details', 'Hold back your address, class schedule and money until you know someone well.'],
      ['Trust your instincts', 'You can leave, stop replying or block someone at any time, without explaining.'],
      ['Get help', 'In an emergency call 911. Baylor Police can be reached at 254-710-2222.']]],
    guidelines: ['Community guidelines', [
      ['Be yourself', 'Use your own recent photos and honest answers. One account per person, 18 or older.'],
      ['Be respectful', 'No harassment, hate, threats or pressure. A "no" is final.'],
      ['Keep it appropriate', 'No sexual or violent content in photos, videos, voice notes or text.'],
      ['Keep it private', 'Do not screenshot, share or look up other people outside the app.'],
      ['Report problems', 'Use Block or report on any profile. Accounts that break these rules can be removed.']]],
  };
};
