// The three occasions and the ready-made flowers sold under each one.
// To add a real photo: put the file in photos/, then add photo: 'file.jpg' and alt: 'what it shows' to that line.
// Files named mock-... are other shops' pictures, for this test only. Replace them all before the site goes public.
// To add another product, copy a line and change the id. Names and prices are guesses until the shop sends real ones.
export const TYPES = { bouquet: 'Bouquet', cup: 'Cup holder' };

export const OCCASIONS = [
  { id: 'birthday', photo: 'mock-cup-1.jpg', alt: 'Peach and pink flowers beside a hot drink in a pink carrier', name: 'Birthday & Wishes', text: 'For birthdays, get well soon, congratulations, or just because.', products: [
    { id: 'BB1', type: 'bouquet', name: 'Bouquet 1', price: 79, photo: 'mock-bouquet-1.jpg', alt: 'Pastel roses and chrysanthemums in lilac paper' },
    { id: 'BB2', type: 'bouquet', name: 'Bouquet 2', price: 99, photo: 'mock-bouquet-2.jpg', alt: 'Pink roses in a lilac carry wrap' },
    { id: 'BB3', type: 'bouquet', name: 'Bouquet 3', price: 129 },
    { id: 'BC1', type: 'cup', name: 'Cup holder 1', price: 59, photo: 'mock-cup-1.jpg', alt: 'Peach and pink flowers beside a hot drink in a pink carrier' },
    { id: 'BC2', type: 'cup', name: 'Cup holder 2', price: 69 },
    { id: 'BC3', type: 'cup', name: 'Cup holder 3', price: 89 },
  ] },
  { id: 'wedding', photo: 'mock-box-1.jpg', alt: 'Pastel flowers in a round pink box', name: 'Wedding & Engagement', text: 'Flowers for the happy couple, with a card in your own words.', products: [
    { id: 'WB1', type: 'bouquet', name: 'Flower box 1', price: 149, photo: 'mock-box-1.jpg', alt: 'Pastel flowers in a round pink box' },
    { id: 'WB2', type: 'bouquet', name: 'Flower box 2', price: 189, photo: 'mock-box-2.jpg', alt: 'Bright pink and peach flowers in a white box with ribbons' },
    { id: 'WB3', type: 'bouquet', name: 'Bouquet 1', price: 229, photo: 'mock-bouquet-1.jpg', alt: 'Pastel roses and chrysanthemums in lilac paper' },
  ] },
  { id: 'convocation', photo: 'mock-bouquet-2.jpg', alt: 'Pink roses in a lilac carry wrap', name: 'Convocation', text: 'Something bright to hold in all the photos.', products: [
    { id: 'CB1', type: 'bouquet', name: 'Bouquet 1', price: 69, photo: 'mock-bouquet-2.jpg', alt: 'Pink roses in a lilac carry wrap' },
    { id: 'CB2', type: 'bouquet', name: 'Bouquet 2', price: 89, photo: 'mock-bouquet-1.jpg', alt: 'Pastel roses and chrysanthemums in lilac paper' },
    { id: 'CB3', type: 'bouquet', name: 'Bouquet 3', price: 109 },
  ] },
];
