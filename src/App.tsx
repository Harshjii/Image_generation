import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { auth, db } from "./lib/firebase";
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, User } from "firebase/auth";
import { collection, getDocs, addDoc, serverTimestamp } from "firebase/firestore";
import { CelebrityTemplate, OperationType } from "./types";
import { INITIAL_CELEBRITIES } from "./constants";
import { handleFirestoreError } from "./lib/errorUtils";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { Sparkles, Upload, Download, Share2, RefreshCw, LogIn, User as UserIcon, Camera, Star, Zap, AlertCircle } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { mergeImages } from "./services/aiService";
import { compressImage } from "./lib/imageUtils";

type Screen = "landing" | "selection" | "upload" | "generating" | "result" | "admin";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [screen, setScreen] = useState<Screen>("landing");
  const [celebrities, setCelebrities] = useState<CelebrityTemplate[]>([]);
  const [selectedCeleb, setSelectedCeleb] = useState<CelebrityTemplate | null>(null);
  const [userImage, setUserImage] = useState<string | null>(null);
  const [mergedImage, setMergedImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);

  // Admin Form State
  const [newCeleb, setNewCeleb] = useState({
    name: "",
    category: "Actor",
    imageUrl: "",
    poseDescription: ""
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchCelebrities = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "celebrities"));
        const fetched = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as CelebrityTemplate[];
        
        if (fetched.length === 0) {
          setCelebrities(INITIAL_CELEBRITIES);
        } else {
          setCelebrities(fetched);
        }
      } catch (err) {
        console.error("Error fetching celebrities:", err);
        setCelebrities(INITIAL_CELEBRITIES);
      }
    };
    fetchCelebrities();
  }, [screen]);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      toast.success("Successfully signed in!");
    } catch (error: any) {
      if (error.code === "auth/popup-closed-by-user") {
        toast.info("Sign-in cancelled. You can still use the app as a guest.");
      } else if (error.code === "auth/cancelled-popup-request") {
        // Ignore multiple popup requests
      } else {
        console.error("Login Error:", error);
        toast.error("Failed to sign in. Please try again.");
      }
    }
  };

  const handleStart = () => {
    setScreen("selection");
  };

  const onDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setUserImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const onAdminDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setNewCeleb(prev => ({ ...prev, imageUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [] },
    multiple: false,
  } as any);

  const { 
    getRootProps: getAdminRootProps, 
    getInputProps: getAdminInputProps, 
    isDragActive: isAdminDragActive 
  } = useDropzone({
    onDrop: onAdminDrop,
    accept: { "image/*": [] },
    multiple: false,
  } as any);

  const handleGenerate = async () => {
    if (!selectedCeleb || !userImage) return;
    setScreen("generating");
    try {
      const result = await mergeImages(userImage, selectedCeleb.name, selectedCeleb.poseDescription || "");
      setMergedImage(result);
      
      // Save to Firestore (Compress if needed to fit 1MB limit)
      if (user) {
        try {
          // Compress to ensure it fits in Firestore (max 1MB)
          const compressed = await compressImage(result, 1024, 1024, 0.7);
          
          await addDoc(collection(db, "merges"), {
            userId: user.uid,
            celebrityId: selectedCeleb.id,
            mergedImageUrl: compressed,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          console.error("Failed to save to history:", err);
          // Don't block the user if history save fails
        }
      }
      
      setScreen("result");
    } catch (error) {
      console.error("Generation Error:", error);
      setScreen("upload");
      alert("Failed to generate image. Please try again.");
    }
  };

  const handleSeedData = async () => {
    try {
      for (const celeb of INITIAL_CELEBRITIES) {
        await addDoc(collection(db, "celebrities"), celeb);
      }
      alert("Data seeded successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "celebrities");
    }
  };

  const handleAddCeleb = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // Compress celebrity photo before saving
      const compressedImage = await compressImage(newCeleb.imageUrl, 800, 800, 0.6);
      
      await addDoc(collection(db, "celebrities"), {
        ...newCeleb,
        imageUrl: compressedImage,
        id: newCeleb.name.toLowerCase().replace(/\s+/g, '-')
      });
      toast.success("Celebrity added successfully!");
      setNewCeleb({ name: "", category: "Actor", imageUrl: "", poseDescription: "" });
      setScreen("selection");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "celebrities");
    }
  };

  const isAdmin = user?.email === "hero3333gup@gmail.com";

  const reset = () => {
    setSelectedCeleb(null);
    setUserImage(null);
    setMergedImage(null);
    setScreen("selection");
  };

  if (loading || !isAuthReady) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
        >
          <RefreshCw className="w-8 h-8 text-saffron" />
        </motion.div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-saffron/30">
        <Toaster position="top-center" richColors />
        <AnimatePresence mode="wait">
          {screen === "landing" && (
            <motion.div
              key="landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden px-4"
            >
              {/* Background Gradients */}
              <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-saffron/20 blur-[120px] rounded-full" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-saffron-light/20 blur-[120px] rounded-full" />
              </div>

              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-center space-y-8 max-w-2xl"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900/50 border border-zinc-800 text-xs font-medium text-saffron-light mb-4">
                  <Sparkles className="w-3 h-3" />
                  <span>AI-Powered Celebrity Merging</span>
                </div>
                <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-white to-saffron-light">
                  Create Your <br />
                  <span className="text-saffron">Celebrity Moment</span> ✨
                </h1>
                <p className="text-zinc-400 text-base sm:text-lg md:text-xl max-w-lg mx-auto px-4">
                  Upload your photo and stand next to your favorite stars. 
                  Realistic AI merging in seconds.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4 px-6 sm:px-0">
                  <Button 
                    onClick={handleStart}
                    size="lg"
                    className="w-full sm:w-auto h-14 px-8 text-lg bg-saffron-gradient hover:opacity-90 rounded-2xl shadow-lg shadow-saffron-glow transition-all hover:scale-105 active:scale-95"
                  >
                    Start Now
                    <Zap className="ml-2 w-5 h-5 fill-current" />
                  </Button>
                  {!user && (
                    <Button 
                      variant="outline" 
                      size="lg" 
                      onClick={handleLogin}
                      className="w-full sm:w-auto h-14 px-8 text-lg border-zinc-800 bg-zinc-900/50 backdrop-blur-xl rounded-2xl hover:bg-zinc-800"
                    >
                      <LogIn className="mr-2 w-5 h-5" />
                      Sign In
                    </Button>
                  )}
                </div>
              </motion.div>

              {/* Floating Cards Preview */}
              <div className="absolute bottom-12 left-0 w-full flex justify-center gap-4 opacity-20 pointer-events-none">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="w-32 h-48 bg-zinc-800 rounded-xl border border-zinc-700" />
                ))}
              </div>
            </motion.div>
          )}

          {screen === "selection" && (
            <motion.div
              key="selection"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="min-h-screen p-6 md:p-12 max-w-6xl mx-auto"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 md:mb-12">
                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-bold">Choose Your Star</h2>
                  <p className="text-zinc-400 text-sm sm:text-base">Select a celebrity to merge with</p>
                </div>
                <div className="flex items-center justify-between md:justify-end gap-4">
                  {isAdmin && (
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => setScreen("admin")} 
                      className="border-saffron/30 text-saffron-light text-xs h-9"
                    >
                      Admin Panel
                    </Button>
                  )}
                  {user ? (
                    <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 bg-zinc-900/50 border border-zinc-800 rounded-2xl">
                      <img src={user.photoURL || ""} alt="" className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border border-zinc-700" referrerPolicy="no-referrer" />
                      <span className="text-xs sm:text-sm font-medium truncate max-w-[100px] sm:max-w-none">{user.displayName}</span>
                    </div>
                  ) : (
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleLogin}
                      className="border-zinc-800 bg-zinc-900/50 rounded-xl hover:bg-zinc-800 h-9 text-xs sm:text-sm"
                    >
                      <LogIn className="mr-2 w-4 h-4" />
                      Sign In
                    </Button>
                  )}
                </div>
              </div>

              <Tabs defaultValue="All" className="w-full space-y-6 sm:space-y-8">
                <div className="overflow-x-auto pb-2 -mx-2 px-2 scrollbar-hide">
                  <TabsList className="bg-zinc-900/50 border border-zinc-800 p-1 rounded-2xl inline-flex min-w-full sm:min-w-0">
                    {["All", "Actor", "Cricketer", "Influencer"].map((cat) => (
                      <TabsTrigger 
                        key={cat} 
                        value={cat}
                        className="rounded-xl px-4 sm:px-6 flex-1 sm:flex-none data-[state=active]:bg-saffron data-[state=active]:text-white text-xs sm:text-sm whitespace-nowrap"
                      >
                        {cat}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>

                {["All", "Actor", "Cricketer", "Influencer"].map((cat) => (
                  <TabsContent key={cat} value={cat} className="mt-0">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                      {celebrities.filter(c => cat === "All" || c.category === cat).map((celeb) => (
                        <motion.div
                          key={celeb.id}
                          whileHover={{ y: -5 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            setSelectedCeleb(celeb);
                            setScreen("upload");
                          }}
                          className="group cursor-pointer"
                        >
                          <Card className="overflow-hidden border-zinc-800 bg-zinc-900/50 backdrop-blur-xl rounded-2xl transition-all group-hover:border-saffron/50">
                            <CardContent className="p-0 relative aspect-[3/4]">
                              <img 
                                src={celeb.imageUrl} 
                                alt={celeb.name} 
                                className="w-full h-full object-cover transition-transform group-hover:scale-110"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                              <div className="absolute bottom-4 left-4 right-4">
                                <Badge variant="secondary" className="mb-2 bg-saffron/20 text-saffron-light border-saffron/30">
                                  {celeb.category}
                                </Badge>
                                <h3 className="font-bold text-lg leading-tight">{celeb.name}</h3>
                              </div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      ))}
                    </div>
                  </TabsContent>
                ))}
              </Tabs>
            </motion.div>
          )}

          {screen === "upload" && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="min-h-screen flex items-center justify-center p-6"
            >
              <div className="max-w-xl w-full space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="text-3xl font-bold">Upload Your Photo</h2>
                  <p className="text-zinc-400">You're merging with <span className="text-saffron-light font-medium">{selectedCeleb?.name}</span></p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                  {/* Selected Celeb Preview */}
                  <div className="space-y-3">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-zinc-500">Target</p>
                    <div className="aspect-[3/4] rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900/50 max-w-[200px] mx-auto sm:max-w-none">
                      <img src={selectedCeleb?.imageUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                  </div>

                  {/* User Upload Area */}
                  <div className="space-y-3">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-zinc-500">Your Photo</p>
                    {userImage ? (
                      <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-saffron/50 bg-zinc-900/50 group max-w-[200px] mx-auto sm:max-w-none">
                        <img src={userImage} alt="" className="w-full h-full object-cover" />
                        <button 
                          onClick={() => setUserImage(null)}
                          className="absolute top-2 right-2 p-2 bg-black/50 backdrop-blur-md rounded-full hover:bg-black/80 transition-colors"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div 
                        {...getRootProps()} 
                        className={`aspect-[3/4] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-4 cursor-pointer transition-all max-w-[200px] mx-auto sm:max-w-none
                          ${isDragActive ? 'border-saffron bg-saffron/10' : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900'}`}
                      >
                        <input {...getInputProps()} />
                        <div className="p-3 sm:p-4 bg-zinc-800 rounded-full">
                          <Camera className="w-6 h-6 sm:w-8 sm:h-8 text-zinc-400" />
                        </div>
                        <div className="text-center px-4">
                          <p className="text-sm sm:font-medium">Click or drag photo</p>
                          <p className="text-[10px] sm:text-xs text-zinc-500 mt-1">PNG, JPG up to 10MB</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <Button 
                    variant="outline" 
                    onClick={() => setScreen("selection")}
                    className="order-2 sm:order-1 flex-1 h-12 sm:h-14 rounded-2xl border-zinc-800 bg-zinc-900/50"
                  >
                    Back
                  </Button>
                  <Button 
                    disabled={!userImage}
                    onClick={handleGenerate}
                    className="order-1 sm:order-2 flex-[2] h-12 sm:h-14 rounded-2xl bg-saffron-gradient hover:opacity-90 shadow-lg shadow-saffron-glow"
                  >
                    Generate Image
                    <Sparkles className="ml-2 w-5 h-5" />
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {screen === "generating" && (
            <motion.div
              key="generating"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-8"
            >
              <div className="relative">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
                  className="w-32 h-32 rounded-full border-2 border-dashed border-saffron/30"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                  >
                    <Sparkles className="w-12 h-12 text-saffron" />
                  </motion.div>
                </div>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-bold">Merging Realities...</h2>
                <p className="text-zinc-400 max-w-xs mx-auto">
                  Our AI is carefully blending your photo with <span className="text-saffron-light">{selectedCeleb?.name}</span>. 
                  This usually takes 10-15 seconds.
                </p>
              </div>
              <div className="flex gap-2">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ repeat: Infinity, duration: 1, delay: i * 0.2 }}
                    className="w-2 h-2 rounded-full bg-saffron"
                  />
                ))}
              </div>
            </motion.div>
          )}

          {screen === "result" && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="min-h-screen flex items-center justify-center p-6"
            >
              <div className="max-w-2xl w-full space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="text-3xl font-bold">Your Moment is Ready!</h2>
                  <p className="text-zinc-400">Looking great with {selectedCeleb?.name}</p>
                </div>

                <Card className="overflow-hidden border-zinc-800 bg-zinc-900/50 backdrop-blur-xl rounded-3xl shadow-2xl shadow-saffron-glow/10">
                  <CardContent className="p-0 relative aspect-square md:aspect-[4/3]">
                    <img src={mergedImage || ""} alt="Merged" className="w-full h-full object-cover" />
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Button 
                    variant="outline"
                    onClick={() => {
                      const link = document.createElement('a');
                      link.href = mergedImage || "";
                      link.download = `celebmerge-${selectedCeleb?.id}.png`;
                      link.click();
                    }}
                    className="h-14 rounded-2xl border-zinc-800 bg-zinc-900/50"
                  >
                    <Download className="mr-2 w-5 h-5" />
                    Download
                  </Button>
                  <Button 
                    variant="outline"
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({
                          title: 'CelebMerge AI',
                          text: `Check out my photo with ${selectedCeleb?.name}!`,
                          url: window.location.href,
                        });
                      } else {
                        alert("Sharing is not supported on this browser.");
                      }
                    }}
                    className="h-14 rounded-2xl border-zinc-800 bg-zinc-900/50"
                  >
                    <Share2 className="mr-2 w-5 h-5" />
                    Share
                  </Button>
                  <Button 
                    onClick={reset}
                    className="h-14 rounded-2xl bg-saffron-gradient hover:opacity-90 shadow-lg shadow-saffron-glow"
                  >
                    <RefreshCw className="mr-2 w-5 h-5" />
                    Try Again
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {screen === "admin" && (
            <motion.div
              key="admin"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="min-h-screen p-6 md:p-12 max-w-4xl mx-auto"
            >
              <div className="flex items-center justify-between mb-12">
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold">Admin Panel</h2>
                  <p className="text-zinc-400">Manage your celebrity database</p>
                </div>
                <Button variant="outline" onClick={() => setScreen("selection")} className="rounded-xl border-zinc-800">
                  Back to App
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                {/* Add Form */}
                <div className="space-y-6">
                  <h3 className="text-xl font-semibold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-saffron" />
                    Add New Celebrity
                  </h3>
                  <form onSubmit={handleAddCeleb} className="space-y-4 glass-card p-6 rounded-3xl">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-zinc-500 uppercase">Name</label>
                      <input 
                        required
                        value={newCeleb.name}
                        onChange={e => setNewCeleb({...newCeleb, name: e.target.value})}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 focus:border-saffron outline-none transition-all"
                        placeholder="e.g. Shah Rukh Khan"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-zinc-500 uppercase">Category</label>
                      <select 
                        value={newCeleb.category}
                        onChange={e => setNewCeleb({...newCeleb, category: e.target.value})}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 focus:border-saffron outline-none transition-all"
                      >
                        <option value="Actor">Actor</option>
                        <option value="Cricketer">Cricketer</option>
                        <option value="Influencer">Influencer</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-zinc-500 uppercase">Celebrity Photo</label>
                      {newCeleb.imageUrl ? (
                        <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-saffron/50 bg-zinc-900/50 group max-w-[150px]">
                          <img src={newCeleb.imageUrl} alt="" className="w-full h-full object-cover" />
                          <button 
                            type="button"
                            onClick={() => setNewCeleb({...newCeleb, imageUrl: ""})}
                            className="absolute top-2 right-2 p-1.5 bg-black/50 backdrop-blur-md rounded-full hover:bg-black/80 transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div 
                          {...getAdminRootProps()} 
                          className={`aspect-[3/4] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-all max-w-[150px]
                            ${isAdminDragActive ? 'border-saffron bg-saffron/10' : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900'}`}
                        >
                          <input {...getAdminInputProps()} />
                          <Camera className="w-6 h-6 text-zinc-500" />
                          <p className="text-[10px] text-zinc-500 text-center px-2">Upload Star Photo</p>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-zinc-500 uppercase">Pose Description</label>
                      <textarea 
                        required
                        value={newCeleb.poseDescription}
                        onChange={e => setNewCeleb({...newCeleb, poseDescription: e.target.value})}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 focus:border-saffron outline-none transition-all h-24 resize-none"
                        placeholder="Describe the celebrity's pose..."
                      />
                    </div>
                    <Button type="submit" disabled={!newCeleb.imageUrl} className="w-full h-12 bg-saffron-gradient rounded-xl shadow-lg shadow-saffron-glow disabled:opacity-50 disabled:cursor-not-allowed">
                      Add Celebrity
                    </Button>
                  </form>
                </div>

                {/* Current List Preview */}
                <div className="space-y-6">
                  <h3 className="text-xl font-semibold">Current Stars ({celebrities.length})</h3>
                  <ScrollArea className="h-[500px] pr-4">
                    <div className="space-y-3">
                      {celebrities.map(celeb => (
                        <div key={celeb.id} className="flex items-center gap-4 p-3 glass-card rounded-2xl">
                          <img src={celeb.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{celeb.name}</p>
                            <p className="text-xs text-zinc-500">{celeb.category}</p>
                          </div>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleSeedData}
                            className="border-saffron/20 text-saffron-light text-[10px] h-7"
                          >
                            Reset All
                          </Button>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ErrorBoundary>
  );
}

