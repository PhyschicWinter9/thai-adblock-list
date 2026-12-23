import Contribute from './components/Contribute'
import Footer from './components/Footer'
import Header from './components/Header'
import Hero from './components/Hero'
import Notes from './components/Notes'
import SetupGuide from './components/SetupGuide'
import Subscribe from './components/Subscribe'

export default function App() {
  return (
    <>
      <Header />
      <main id="main">
        <Hero />
        <Subscribe />
        <SetupGuide />
        <Notes />
        <Contribute />
      </main>
      <Footer />
    </>
  )
}
