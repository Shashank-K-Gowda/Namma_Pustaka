import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  onSnapshot, 
  orderBy, 
  addDoc, 
  updateDoc, 
  doc, 
  setDoc, 
  getDoc,
  where,
  Timestamp,
  serverTimestamp,
  Firestore
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth, signInWithGoogle, logout } from './lib/firebase';
import { AppUser, Book, Transaction, UserRole } from './types';
import { cn, formatDate } from './lib/utils';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
import { 
  Book as BookIcon, 
  Scan, 
  Trophy, 
  User, 
  LogOut, 
  Search, 
  Plus, 
  X, 
  ChevronRight,
  BookOpen,
  Calendar,
  Star,
  Loader2,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getKannadaSummary, getInsideLook } from './services/geminiService';
import { Html5QrcodeScanner } from 'html5-qrcode';

// --- Sub-components ---

const StatsCard = ({ title, value, icon: Icon, color }: any) => (
  <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
    <div className={cn("p-3 rounded-xl", color)}>
      <Icon className="w-6 h-6 text-white" />
    </div>
    <div>
      <p className="text-gray-500 text-xs font-medium">{title}</p>
      <p className="text-xl font-bold text-gray-900">{value}</p>
    </div>
  </div>
);

const BookCard = ({ book, onClick }: { book: Book, onClick: () => void }) => (
  <motion.div 
    layoutId={book.id}
    onClick={onClick}
    whileTap={{ scale: 0.98 }}
    className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 cursor-pointer group"
  >
    <div className="aspect-[3/4] relative overflow-hidden bg-gray-100">
      {book.coverImageUrl ? (
        <img 
          src={book.coverImageUrl} 
          alt={book.title} 
          className="w-full h-full object-cover transition-transform group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 gap-2">
          <BookIcon className="w-12 h-12 stroke-1" />
          <span className="text-xs">{book.category}</span>
        </div>
      )}
      {!book.isAvailable && (
        <div className="absolute inset-0 bg-black/40 flex items-center justify-center backdrop-blur-[2px]">
          <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-wider">
            Borrowed
          </span>
        </div>
      )}
    </div>
    <div className="p-3">
      <h3 className="font-bold text-gray-900 text-sm line-clamp-1 group-hover:text-amber-600 transition-colors">
        {book.title}
      </h3>
      <p className="text-gray-500 text-[10px] truncate">{book.author}</p>
    </div>
  </motion.div>
);

// --- Main App Component ---

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [books, setBooks] = useState<Book[]>([]);
  const [activeTab, setActiveTab] = useState<'catalog' | 'scan' | 'leaderboard' | 'profile'>('catalog');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingBook, setIsAddingBook] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [insideLookLoading, setInsideLookLoading] = useState(false);
  const [leaders, setLeaders] = useState<AppUser[]>([]);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [bookReviews, setBookReviews] = useState<Review[]>([]);
  const [activeBorrowings, setActiveBorrowings] = useState<Transaction[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          setUser(userDoc.data() as AppUser);
        } else {
          const newUser: AppUser = {
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || 'Student',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || '',
            role: firebaseUser.email === 'preethammr75@gmail.com' ? UserRole.ADMIN : UserRole.STUDENT,
            totalBooksRead: 0,
            points: 0
          };
          await setDoc(doc(db, 'users', firebaseUser.uid), newUser);
          setUser(newUser);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    
    const q = query(collection(db, 'books'), orderBy('addedAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const booksData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Book));
      setBooks(booksData);
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!selectedBook) {
      setBookReviews([]);
      return;
    }
    const q = query(
      collection(db, 'reviews'), 
      where('bookId', '==', selectedBook.id),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reviews = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Review));
      setBookReviews(reviews);
    });
    return () => unsubscribe();
  }, [selectedBook]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'transactions'), where('userId', '==', user.uid), where('status', '==', 'issued'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const trans = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setActiveBorrowings(trans);
    });
    return () => unsubscribe();
  }, [user]);

  const handleBorrow = async (book: Book) => {
    if (!user || !book.isAvailable) return;
    
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14);

    try {
      const transaction: Omit<Transaction, 'id'> = {
        bookId: book.id,
        userId: user.uid,
        userName: user.name,
        bookTitle: book.title,
        issueDate: serverTimestamp(),
        dueDate: Timestamp.fromDate(dueDate),
        status: 'issued'
      };

      await addDoc(collection(db, 'transactions'), transaction);
      await updateDoc(doc(db, 'books', book.id), { isAvailable: false });
      
      setSelectedBook(prev => prev ? { ...prev, isAvailable: false } : null);
      alert(`ಹುರ್ರೇ! ನೀವು "${book.title}" ಪುಸ್ತಕವನ್ನು ಪಡೆದಿದ್ದೀರಿ. ${formatDate(dueDate)} ರೊಳಗೆ ಹಿಂತಿರುಗಿಸಿ.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
    }
  };

  const handleReturn = async (book: Book) => {
    if (!user) return;
    const trans = activeBorrowings.find(t => t.bookId === book.id);
    if (!trans) return;

    try {
      await updateDoc(doc(db, 'transactions', trans.id), {
        status: 'returned',
        returnDate: serverTimestamp()
      });
      await updateDoc(doc(db, 'books', book.id), { isAvailable: true });
      await updateDoc(doc(db, 'users', user.uid), {
        totalBooksRead: (user.totalBooksRead || 0) + 1,
        points: (user.points || 0) + 10
      });
      
      setSelectedBook(prev => prev ? { ...prev, isAvailable: true } : null);
      alert("ಪುಸ್ತಕವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ! ನಿಮಗೆ 10 ಅಂಕಗಳು ಸಿಕ್ಕಿವೆ.");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'transactions');
    }
  };

  const handleSubmitReview = async () => {
    if (!user || !selectedBook || !reviewComment) return;
    try {
      await addDoc(collection(db, 'reviews'), {
        bookId: selectedBook.id,
        userId: user.uid,
        userName: user.name,
        rating: reviewRating,
        comment: reviewComment,
        createdAt: serverTimestamp()
      });
      setReviewComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'reviews');
    }
  };

  const handleGenerateSummary = async (book: Book) => {
    if (book.summaryKannada) return;
    setSummaryLoading(true);
    const summary = await getKannadaSummary(book.title, book.author, book.category);
    await updateDoc(doc(db, 'books', book.id), { summaryKannada: summary });
    setSelectedBook(prev => prev ? { ...prev, summaryKannada: summary } : null);
    setSummaryLoading(false);
  };

  const handleGetInsideLook = async (book: Book) => {
    if (book.insideLook) return;
    setInsideLookLoading(true);
    const look = await getInsideLook(book.title, book.author);
    await updateDoc(doc(db, 'books', book.id), { insideLook: look });
    setSelectedBook(prev => prev ? { ...prev, insideLook: look } : null);
    setInsideLookLoading(false);
  };

  const filteredBooks = books.filter(b => 
    b.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    b.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  useEffect(() => {
    if (activeTab === 'scan') {
      const scanner = new Html5QrcodeScanner(
        "qr-reader",
        { fps: 10, qrbox: { width: 250, height: 250 } },
        /* verbose= */ false
      );

      scanner.render(async (decodedText) => {
        const bookQuery = query(collection(db, 'books'), where('qrCode', '==', decodedText));
        onSnapshot(bookQuery, (snapshot) => {
          if (!snapshot.empty) {
            const book = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Book;
            setSelectedBook(book);
            scanner.clear();
            setActiveTab('catalog');
          } else {
            alert("ಪುಸ್ತಕ ಸಿಗಲಿಲ್ಲ (Book not found).");
          }
        }, (err) => handleFirestoreError(err, OperationType.GET, 'books'));
      }, (err) => {});

      return () => {
        scanner.clear().catch(e => console.error("Scanner cleanup error", e));
      };
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'leaderboard') {
      const q = query(collection(db, 'users'), orderBy('totalBooksRead', 'desc'), where('totalBooksRead', '>', 0));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const leaderData = snapshot.docs.map(doc => doc.data() as AppUser);
        setLeaders(leaderData);
      });
      return () => unsubscribe();
    }
  }, [activeTab]);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#F9F7F2]">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <BookIcon className="w-10 h-10 text-amber-600" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center p-6 bg-[#F9F7F2] text-center">
        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="max-w-xs space-y-6"
        >
          <div className="relative w-32 h-32 mx-auto">
            <motion.div 
              animate={{ rotate: [0, -5, 5, 0] }}
              transition={{ repeat: Infinity, duration: 4 }}
              className="absolute inset-0 bg-amber-100 rounded-full" 
            />
            <BookIcon className="absolute inset-0 m-auto w-16 h-16 text-amber-600" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-black text-gray-900 tracking-tight">ನಮ್ಮ ಪುಸ್ತಕ</h1>
            <p className="text-gray-600 font-medium leading-relaxed">
              ನಮ್ಮ ಶಾಲೆಯ ಡಿಜಿಟಲ್ ಲೈಬ್ರರಿಗೆ ಸುಸ್ವಾಗತ!<br/>ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ, ವಿದ್ಯಾರ್ಥಿಗಳಿಂದ.
            </p>
          </div>
          <button 
            onClick={signInWithGoogle}
            className="w-full bg-white text-gray-900 font-bold py-4 px-6 rounded-2xl shadow-xl flex items-center justify-center gap-3 border border-gray-100 hover:bg-gray-50 active:scale-95 transition-all"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
            Sign in as Student
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F7F2] pb-24 font-sans selection:bg-amber-200">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div className="flex items-center gap-2">
            <div className="bg-amber-600 p-1.5 rounded-lg">
              <BookIcon className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900">ನಮ್ಮ ಪುಸ್ತಕ</h1>
          </div>
          <div className="flex items-center gap-3">
             {user.role === UserRole.TEACHER && (
               <button 
                 onClick={() => setIsAddingBook(true)}
                 className="p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-amber-100 hover:text-amber-600 transition-colors"
                >
                 <Plus className="w-5 h-5" />
               </button>
             )}
             <img src={user.photoURL} alt={user.name} className="w-9 h-9 rounded-full border-2 border-white shadow-sm" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-lg mx-auto px-6 py-6 space-y-8">
        {activeTab === 'catalog' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="ಹುಡುಕಿ (Book name, Author...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white border-0 ring-1 ring-gray-200 rounded-2xl py-3.5 pl-10 pr-12 focus:ring-2 focus:ring-amber-500 shadow-sm transition-all text-sm outline-none"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 bg-gray-50 rounded-lg">
                  <Filter className="w-4 h-4 text-gray-400" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {filteredBooks.length > 0 ? (
                filteredBooks.map(book => (
                  <BookCard 
                    key={book.id} 
                    book={book} 
                    onClick={() => setSelectedBook(book)} 
                  />
                ))
              ) : (
                <div className="col-span-2 py-12 text-center space-y-3">
                  <BookOpen className="w-12 h-12 text-gray-300 mx-auto" />
                  <p className="text-gray-400 text-sm">ಪುಸ್ತಕಗಳು ಕಂಡುಬಂದಿಲ್ಲ.</p>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'scan' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 text-center">
             <div className="bg-white p-8 rounded-[2rem] shadow-xl border border-gray-50 space-y-6">
                <div className="w-20 h-20 bg-amber-100 rounded-2xl flex items-center justify-center mx-auto">
                  <Scan className="w-10 h-10 text-amber-600" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-black text-gray-900">QR ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ</h2>
                  <p className="text-sm text-gray-500 px-6">
                    ಪುಸ್ತಕವನ್ನು ಪಡೆಯಲು ಅಥವಾ ಹಿಂತಿರುಗಿಸಲು ಅದರ ಮೇಲಿರುವ QR ಕೋಡ್ ನತ್ತ ಕ್ಯಾಮೆರಾ ಹಿಡಿಯಿರಿ.
                  </p>
                </div>
                <div id="qr-reader" className="w-full aspect-square bg-gray-50 rounded-2xl overflow-hidden border-2 border-dashed border-gray-200" />
             </div>
          </motion.div>
        )}

        {activeTab === 'leaderboard' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            <h2 className="text-2xl font-black text-gray-900 flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-500" />
              ಟಾಪ್ ಓದುಗರು
            </h2>
            <div className="space-y-3">
              {leaders.map((leader, i) => (
                <div key={leader.uid} className="bg-white p-4 rounded-2xl flex items-center gap-4 shadow-sm border border-gray-100">
                  <span className={cn(
                    "w-8 font-black text-lg",
                    i === 0 ? "text-amber-500" : i === 1 ? "text-gray-400" : i === 2 ? "text-amber-700" : "text-gray-300"
                  )}>
                    #{i + 1}
                  </span>
                  <img src={leader.photoURL} alt={leader.name} className="w-10 h-10 rounded-full bg-gray-100" />
                  <div className="flex-1">
                    <p className="font-bold text-gray-900 leading-none">{leader.name}</p>
                    <p className="text-xs text-gray-500 mt-1">{leader.totalBooksRead} ಪುಸ್ತಕಗಳು</p>
                  </div>
                  <div className="text-right">
                    <span className="text-amber-600 font-black">{leader.points}</span>
                    <p className="text-[10px] text-gray-400">ಅಂಕಗಳು</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {activeTab === 'profile' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="relative">
                <img src={user.photoURL} alt={user.name} className="w-24 h-24 rounded-[2rem] border-4 border-white shadow-xl bg-gray-100" />
                <div className="absolute -bottom-2 -right-2 bg-amber-500 text-white p-2 rounded-xl shadow-lg">
                  <Star className="w-4 h-4 fill-current" />
                </div>
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-900">{user.name}</h2>
                <p className="text-amber-600 font-bold uppercase tracking-widest text-[10px] mt-1">{user.role}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <StatsCard 
                title="ಓದಿದ ಪುಸ್ತಕಗಳು" 
                value={user.totalBooksRead} 
                icon={BookOpen} 
                color="bg-blue-500" 
              />
              <StatsCard 
                title="ನನ್ನ ಅಂಕಗಳು" 
                value={user.points} 
                icon={Star} 
                color="bg-amber-500" 
              />
            </div>

            {activeBorrowings.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-lg font-black text-gray-900 px-1">ನನ್ನ ಬಳಿ ಇರುವ ಪುಸ್ತಕಗಳು</h3>
                <div className="space-y-3">
                  {activeBorrowings.map(trans => {
                    const isOverdue = trans.dueDate?.toDate() < new Date();
                    return (
                      <div key={trans.id} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-gray-900 text-sm">{trans.bookTitle}</p>
                          <p className={cn(
                            "text-[10px] font-bold mt-1",
                            isOverdue ? "text-red-500" : "text-gray-400"
                          )}>
                            {isOverdue ? "ಹಿಂತಿರುಗಿಸುವುದು ತಡವಾಗಿದೆ!" : `ಹಿಂತಿರುಗಿಸಬೇಕಾದ ದಿನ: ${formatDate(trans.dueDate)}`}
                          </p>
                        </div>
                        <button 
                          onClick={() => {
                            const book = books.find(b => b.id === trans.bookId);
                            if (book) setSelectedBook(book);
                          }}
                          className="p-2 bg-amber-50 text-amber-600 rounded-lg"
                        >
                          <BookIcon className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {user.email === 'preethammr75@gmail.com' && (
              <button 
                onClick={async () => {
                  const INITIAL_BOOKS = [
                    { title: "Malgudi Days", author: "R.K. Narayan", category: "Story", coverImageUrl: "https://m.media-amazon.com/images/I/719f9O-G4rL.jpg", isAvailable: true, qrCode: "BOOK-001", summaryKannada: "ಮಾಲ್ಗುಡಿ ಎಂಬ ಕಾಲ್ಪನಿಕ ಹಳ್ಳಿಯ ಸುಂದರ ಕಥೆಗಳ ಸಂಗ್ರಹ.", insideLook: "ಸ್ವಾಮಿಯು ತನ್ನ ಗೆಳೆಯರೊಂದಿಗೆ ಶಾಲೆಯಿಂದ ಓಡಿ ಹೋದಾಗ ಏನಾಯಿತು?", addedAt: serverTimestamp() },
                    { title: "Wings of Fire", author: "A.P.J. Abdul Kalam", category: "Biography", coverImageUrl: "https://m.media-amazon.com/images/I/71u9iU2NfIL.jpg", isAvailable: true, qrCode: "BOOK-002", summaryKannada: "ಡಾ. ಅಬ್ದುಲ್ ಕಲಾಂ ಅವರ ಸ್ಫೂರ್ತಿದಾಯಕ ಜೀವನದ ಪಯಣ.", insideLook: "ರಾಮೇಶ್ವರಂನ ಪುಟ್ಟ ಹುಡುಗ ಭಾರತದ ಕ್ಷಿಪಣಿ ಮನುಷ್ಯನಾದ ರೋಚಕ ಕಥೆ.", addedAt: serverTimestamp() },
                    { title: "Experiments with Truth", author: "Mahatma Gandhi", category: "Biography", coverImageUrl: "https://m.media-amazon.com/images/I/71ZpTfOaD3L.jpg", isAvailable: true, qrCode: "BOOK-003", summaryKannada: "ಗಾಂಧೀಜಿಯವರ ಸತ್ಯ ಮತ್ತು ಅಹಿಂಸೆಯ ಹೋರಾಟದ ಕಥೆ.", insideLook: "ಒಂದು ಸಣ್ಣ ಸುಳ್ಳು ಒಬ್ಬನ ಜೀವನವನ್ನು ಹೇಗೆ ಬದಲಿಸಬಹುದು?", addedAt: serverTimestamp() }
                  ];
                  try {
                    for (const book of INITIAL_BOOKS) {
                      await addDoc(collection(db, 'books'), book);
                    }
                    alert("ಪುಸ್ತಕಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಸೇರಿಸಲಾಗಿದೆ!");
                  } catch (error) {
                    handleFirestoreError(error, OperationType.WRITE, 'books');
                  }
                }}
                className="w-full bg-amber-50 text-amber-700 font-bold py-3 rounded-2xl border border-amber-100"
              >
                Seed Demo Books
              </button>
            )}

            <button 
              onClick={logout}
              className="w-full bg-gray-100 text-gray-600 font-bold py-4 rounded-2xl flex items-center justify-center gap-2 hover:bg-red-50 hover:text-red-600 transition-colors"
            >
              <LogOut className="w-5 h-5" />
              Sign Out
            </button>
          </motion.div>
        )}
      </main>

      {/* Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/90 backdrop-blur-xl border-t border-gray-100 px-4 pb-safe">
        <div className="max-w-lg mx-auto flex items-center justify-around h-20">
          {[
            { id: 'catalog', icon: BookIcon, label: 'ಪುಸ್ತಕಗಳು' },
            { id: 'scan', icon: Scan, label: 'ಸ್ಕ್ಯಾನ್' },
            { id: 'leaderboard', icon: Trophy, label: 'ಲೀಡರ್ಬೋರ್ಡ್' },
            { id: 'profile', icon: User, label: 'ಪ್ರೊಫೈಲ್' }
          ].map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button 
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={cn(
                  "flex flex-col items-center gap-1.5 transition-all relative flex-1",
                  isActive ? "text-amber-600" : "text-gray-400"
                )}
              >
                {isActive && (
                  <motion.div 
                    layoutId="nav-glow"
                    className="absolute -top-1 w-8 h-1 bg-amber-600 rounded-full"
                  />
                )}
                <item.icon className={cn("w-6 h-6", isActive ? "stroke-[2.5]" : "stroke-[1.5]")} />
                <span className="text-[10px] font-black">{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Book Detail Modal */}
      <AnimatePresence>
        {selectedBook && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center px-0 sm:px-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setSelectedBook(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              layoutId={selectedBook.id}
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              className="relative w-full max-w-lg bg-[#FAF9F6] rounded-t-[2.5rem] sm:rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="overflow-y-auto no-scrollbar pb-12">
                <div className="aspect-[4/5] relative">
                  {selectedBook.coverImageUrl ? (
                    <img src={selectedBook.coverImageUrl} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-amber-50 flex items-center justify-center text-amber-200">
                      <BookIcon className="w-32 h-32 stroke-1" />
                    </div>
                  )}
                  <button 
                    onClick={() => setSelectedBook(null)}
                    className="absolute top-6 right-6 p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/40 transition-all"
                  >
                    <X className="w-6 h-6" />
                  </button>
                  <div className="absolute bottom-0 left-0 right-0 p-8 pt-20 bg-gradient-to-t from-[#FAF9F6] via-[#FAF9F6]/80 to-transparent">
                    <p className="text-amber-600 font-bold uppercase tracking-widest text-[10px] mb-2">{selectedBook.category}</p>
                    <h2 className="text-3xl font-black text-gray-900 leading-tight">{selectedBook.title}</h2>
                    <p className="text-gray-500 font-medium text-sm mt-1">by {selectedBook.author}</p>
                  </div>
                </div>

                <div className="px-8 space-y-8 pb-32">
                   <div className="flex gap-4">
                      <div className="flex-1 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-3">
                         <Star className="w-5 h-5 text-amber-400 fill-current" />
                         <span className="font-black text-gray-900">4.8</span>
                      </div>
                      <div className="flex-1 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-3">
                         <Calendar className="w-5 h-5 text-blue-400" />
                         <span className="font-black text-gray-900 text-xs">2024</span>
                      </div>
                   </div>

                   <div className="space-y-4">
                     <div className="flex items-center justify-between">
                       <h3 className="text-xl font-black text-gray-900">ಪುಸ್ತಕದ ಸಾರಾಂಶ</h3>
                       {!selectedBook.summaryKannada && !summaryLoading && (
                         <button 
                            onClick={() => handleGenerateSummary(selectedBook)}
                            className="bg-amber-100 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5"
                          >
                           <Star className="w-3 h-3 fill-current" />
                           GenAI ಸಾರಾಂಶ
                         </button>
                       )}
                     </div>
                     <div className="bg-amber-50/50 p-6 rounded-3xl border border-amber-100/50 relative min-h-[100px]">
                        {summaryLoading ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-4 text-amber-600/50">
                            <Loader2 className="w-6 h-6 animate-spin" />
                            <p className="text-[10px] font-bold uppercase">ಭಾಷಾಂತರವಾಗುತ್ತಿದೆ...</p>
                          </div>
                        ) : (
                          <p className="text-gray-700 leading-relaxed font-medium">
                            {selectedBook.summaryKannada || "ಸಾರಾಂಶ ಸಿದ್ಧಪಡಿಸಲು ಮೇಲಿನ ಬಟನ್ ಒತ್ತಿ."}
                          </p>
                        )}
                        <div className="absolute top-2 right-2 opacity-10">
                          <BookIcon className="w-12 h-12 text-amber-900" />
                        </div>
                     </div>
                   </div>

                   <div className="space-y-4">
                     <div className="flex items-center justify-between px-1">
                       <h3 className="text-xl font-black text-gray-900">ಪುಸ್ತಕದ ಒಳನೋಟ (Inside Look)</h3>
                       {!selectedBook.insideLook && !insideLookLoading && (
                         <button 
                            onClick={() => handleGetInsideLook(selectedBook)}
                            className="bg-blue-100 text-blue-700 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5"
                          >
                           <BookOpen className="w-3 h-3" />
                           ಒಳನೋಟ ತಿಳಿಯಿರಿ
                         </button>
                       )}
                     </div>
                     <div className="bg-blue-50/50 p-6 rounded-3xl border border-blue-100/50 relative min-h-[100px]">
                        {insideLookLoading ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-4 text-blue-600/50">
                            <Loader2 className="w-6 h-6 animate-spin" />
                            <p className="text-[10px] font-bold uppercase">ತೆರೆಯಲಾಗುತ್ತಿದೆ...</p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <p className="text-blue-900 font-serif italic text-lg leading-relaxed">
                              {selectedBook.insideLook ? `"${selectedBook.insideLook}"` : "ಪುಸ್ತಕದ ಮೊದಲ ಸಾಲನ್ನು ನೋಡಲು ಮೇಲಿನ ಬಟನ್ ಒತ್ತಿ!"}
                            </p>
                          </div>
                        )}
                        <div className="absolute -bottom-2 -right-2 opacity-5 scale-150 rotate-12">
                          <BookOpen className="w-24 h-24 text-blue-900" />
                        </div>
                     </div>
                   </div>

                   <div className="space-y-4">
                     <h3 className="text-xl font-black text-gray-900 px-1">ರಿವ್ಯೂ ಕಾರ್ನರ್ (Reviews)</h3>
                     <div className="space-y-3">
                        {bookReviews.map((review) => (
                          <div key={review.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm space-y-2">
                             <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1">
                                  {[1,2,3,4,5].map(s => (
                                    <Star key={s} className={cn("w-3 h-3", s <= review.rating ? "text-amber-400 fill-current" : "text-gray-200")} />
                                  ))}
                                </div>
                                <span className="text-[10px] text-gray-400">{formatDate(review.createdAt)}</span>
                             </div>
                             <p className="text-gray-600 text-sm">{review.comment}</p>
                             <div className="flex items-center gap-2 pt-1">
                                <div className="w-5 h-5 rounded-full bg-amber-100 flex items-center justify-center text-[10px] font-bold text-amber-700">
                                  {review.userName[0]}
                                </div>
                                <span className="text-[10px] font-bold text-gray-400 uppercase">{review.userName}</span>
                             </div>
                          </div>
                        ))}
                        {bookReviews.length === 0 && (
                          <p className="text-center text-gray-400 text-xs py-4">ಇನ್ನೂ ಯಾರೂ ರಿವ್ಯೂ ಬರೆದಿಲ್ಲ.</p>
                        )}
                     </div>

                     <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-gray-400 uppercase">ನಿಮ್ಮ ರೇಟಿಂಗ್</p>
                          <div className="flex items-center gap-2">
                            {[1,2,3,4,5].map(s => (
                              <button key={s} onClick={() => setReviewRating(s)}>
                                <Star className={cn("w-6 h-6", s <= reviewRating ? "text-amber-400 fill-current" : "text-gray-200")} />
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-gray-400 uppercase">ನಿಮ್ಮ ಅನಿಸಿಕೆ (One sentence)</p>
                          <input 
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="ಪುಸ್ತಕ ಹೇಗಿದೆ?"
                            className="w-full bg-gray-50 border-0 ring-1 ring-gray-100 rounded-xl py-3 px-4 focus:ring-2 focus:ring-amber-500 outline-none text-sm"
                          />
                        </div>
                        <button 
                          onClick={handleSubmitReview}
                          disabled={!reviewComment}
                          className="w-full bg-gray-900 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition-all active:scale-95"
                        >
                          ರಿವ್ಯೂ ಪೋಸ್ಟ್ ಮಾಡಿ
                        </button>
                     </div>
                   </div>
                </div>
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-[#FAF9F6] via-[#FAF9F6] to-transparent">
                {selectedBook.isAvailable ? (
                  <button 
                    onClick={() => handleBorrow(selectedBook)}
                    className="w-full bg-amber-600 text-white font-black py-5 rounded-2xl shadow-xl shadow-amber-600/20 flex items-center justify-center gap-3 hover:bg-amber-700 active:scale-95 transition-all"
                  >
                    ನನಗಿರಲಿ (Reserve for Me)
                    <ChevronRight className="w-5 h-5" />
                  </button>
                ) : (
                  activeBorrowings.some(t => t.bookId === selectedBook.id) ? (
                    <button 
                      onClick={() => handleReturn(selectedBook)}
                      className="w-full bg-green-600 text-white font-black py-5 rounded-2xl shadow-xl shadow-green-600/20 flex items-center justify-center gap-3 hover:bg-green-700 active:scale-95 transition-all"
                    >
                      ಹಿಂದಿರುಗಿಸಿ (Return Book)
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  ) : (
                    <div className="w-full bg-gray-100 text-gray-400 font-black py-5 rounded-2xl flex items-center justify-center gap-3 text-sm">
                      ಈಗಾಗಲೇ ಬೇರೆಯವರು ಓದುತ್ತಿದ್ದಾರೆ
                    </div>
                  )
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Admin: Add Book Modal (Mocked for teacher role) */}
      <AnimatePresence>
        {isAddingBook && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
             <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsAddingBook(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-sm bg-white rounded-[2rem] p-8 shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-black text-gray-900">ಹೊಸ ಪುಸ್ತಕ ಸೇರಿಸಿ</h2>
                <button onClick={() => setIsAddingBook(false)} className="p-1 text-gray-400"><X /></button>
              </div>
              <form className="space-y-4" onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const newBook: Omit<Book, 'id'> = {
                  title: formData.get('title') as string,
                  author: formData.get('author') as string,
                  category: formData.get('category') as string,
                  isAvailable: true,
                  qrCode: `BOOK-${Date.now()}`,
                  addedAt: serverTimestamp()
                };
                await addDoc(collection(db, 'books'), newBook);
                setIsAddingBook(false);
              }}>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Title</label>
                  <input name="title" required className="w-full bg-gray-50 rounded-xl px-4 py-3 border-0 ring-1 ring-gray-100 focus:ring-2 focus:ring-amber-500 transition-all outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Author</label>
                  <input name="author" required className="w-full bg-gray-50 rounded-xl px-4 py-3 border-0 ring-1 ring-gray-100 focus:ring-2 focus:ring-amber-500 transition-all outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Category</label>
                  <select name="category" className="w-full bg-gray-50 rounded-xl px-4 py-3 border-0 ring-1 ring-gray-100 focus:ring-2 focus:ring-amber-500 transition-all outline-none">
                    <option>Story</option>
                    <option>Science</option>
                    <option>History</option>
                    <option>Biography</option>
                  </select>
                </div>
                <button type="submit" className="w-full bg-gray-900 text-white font-black py-4 rounded-xl shadow-lg mt-4 shadow-gray-900/20">ಸೇರಿಸಿ (Add Book)</button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
