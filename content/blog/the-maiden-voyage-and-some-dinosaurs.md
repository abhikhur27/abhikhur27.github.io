---
title: "The maiden voyage (and some dinosaurs)"
date: 2026-12-01T18:11:08.041Z
id: the-maiden-voyage-and-some-dinosaurs
---
Song of the week: When I Come Around · Green Day

Book of the week: The Undiscovered Self · Carl Jung

Movie of the week: You Can See Everything · 4.2/5

Hello all, and welcome to the maiden voyage of my self-indulgent newsletter, where I have decided I will become my own muse. Consider this an early New Year’s resolution. I’ve decided to do this to avoid social media, since 1) I post for myself anyway, and 2) I don’t have time to spend on that cesspool of mostly mediocre media.

The quote goes something like this:

“Write to please yourself. When you write to please others, you end up pleasing no one.”
- Ben Franklin, probably.

I know what everyone reading this thinks, especially my peers.

“You must believe you’re above it all, you pretentious ass.”
- A vocal minority of my peers

To answer that question, I do think that, and you can go ahead and unsubscribe.

I digress.

I’ll tackle whatever has my attention that week, usually something I’m learning about. There’ll also be a devlog to hold myself accountable to making something cool every week. Ideally, someone sees it and thinks:

“Wow, that’s cool.”
- Someone

Or even:

“Wow, that’s cool. I should be like that guy.”
- Someone

Even better, someone gets inspired to build their own cool thing. I’ll try to include something interactive for those who need it. My hope is that most everyone is intellectually titillated.

I also have plenty of opinions, and those will be getting shared. At the very least, expect a weekly movie, song, and book. The book section will reflect whatever I’m currently reading. Once I reach its terminus, you’ll all be blessed with a review. Movie reviews depend on whether I have time. As someone I know would say:

“I’m a busy cookie.”
- Someone I know

Skip to the devlog (#devlog). (Lame. I think my writing is interesting.)

Let me make something very clear, I will be writing each of these by hand, with the exception of spell check and grammar check (without sentence rewrite suggestions, etc.). Don’t get me wrong, my whole life at this point is now one large cron job (https://en.wikipedia.org/wiki/Cron). I use AI to organize my digital life and manage my business interests, but best believe I refuse to let it think for me. I refuse to be a so-called meat proxy (https://en.wiktionary.org/wiki/meat_proxy). There is a bell curve of proper AI usage.

Peer review pending. Probably forever.
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/ai-bell-curve.png

Dinosaurs. Finally.

Today I want to talk about dinosaurs, specifically biomechanical and locomotion simulation. Now, I’m sure you all have questions.

“We have questions!”
- You all

I’m here to answer them. I spent the better part of my Thanksgiving break in the San Francisco Bay Area.

Me, in front of a very subtle local landmark.
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/golden-gate.jpg

Bomb pad see ew from Thai Spice (https://www.thaispicesanfrancisco.com/).
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/pad-see-ew.jpg

The Bay Area has the San Andreas, Hayward, and Calaveras faults (https://earthquake.usgs.gov/earthquakes/events/1906calif/virtualtour/bayarea.php), among others. The rabbit hole started with my curiosity about these fault lines, and consequently seismographs. Seismographs are quite neat. (You will come to find out that I love data and working with said data.)

Seismograph stream: https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/#seismograph

A seismometer records a signal changing over time. Typically, scientists use a fast Fourier transform (https://en.wikipedia.org/wiki/Fast_Fourier_transform) to separate the signal into its frequency ingredients: how much of the motion is slow, how much is fast, and everything in between. Imagine pulling apart a chord to see the notes. An inverse transform puts those ingredients back into a waveform. Working backward from the data to figure out what happened is what piqued my interest.

Now, this combines my geological curiosities with another project that I have shelved till time and supplies allow. That same idea of working backward from the evidence comes up again here. It goes like this, I saw a video of Pollen Robotics’ Microduck (https://pollen-robotics.com/microduck/) at an NVIDIA talk, but the price tag was what had turned me away.

The original Microduck. Clip: Pollen Robotics / Hugging Face.
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/microduck.gif

My duck, still enjoying the affordable world of CAD.
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/my-duck.jpg

After more research, the servos looked like a big part of the cost. So I used NVIDIA Omniverse (https://www.nvidia.com/en-us/omniverse/) to work on my duck in simulation before buying a bag of motors. Omniverse connects tools for building and simulating 3D worlds. For a robot, that means giving a digital model motors, sensors, and a floor to fall over on while you figure things out. Looking into locomotion simulation is where the dinosaurs came in.

An extremely educated gander

I know you’ve been waiting for the meat and potatoes of today’s newsletter, so here we go. We’ll be a little reductive today. Something I’m always working on is explaining the complicated simply.

Researchers use laser scans of footprints and the geometry of dinosaur bones to estimate how much the dinosaur weighed and how it moved. For the ground, they can break the dirt down into millions of little grains in a simulation and see what happens when a foot steps into it. We’re being reductive, but that’s the basic idea.

One footprint study (https://www.pnas.org/doi/10.1073/pnas.1416252111) used X-ray recordings of a living bird’s foot and a granular simulation to understand how tracks form below the surface. The dirt becomes a collection of interacting particles. You can watch how a moving foot rearranges it, then compare the resulting track with real ones. Funny enough, it’s an expensive way to play in the mud.

Mussaurus, reconstructed from the Otero et al. (2019) study (https://doi.org/10.6084/m9.figshare.7963478.v1). CC BY 4.0.
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/dinosaur-model.svg

From there, researchers take an extremely educated gander at muscular and skeletal loads. That sounds easy because I just said it, and I make things sound easy, but it is far from simple. Bones can become meshes or simplified shapes, a set of digital Lego bricks if you will. The model then tracks where forces go as the animal takes a step.

If you’ve played one of my favorite puzzle/simulation games, Poly Bridge (https://store.steampowered.com/app/367450/Poly_Bridge/), you know the parts of a bridge get redder as their loads approach the game’s limit. That’s the basic idea.

Poly Bridge, by Dry Cactus. This one does not pass inspection. Replay via Know Your Meme (https://knowyourmeme.com/memes/subcultures/poly-bridge).
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/polybridge-collapse.gif

They do the same with different gaits, tendons, and muscles. Importantly, bones are mostly rigid, while muscles and tendons act a little like cables and springs, respectively. They test these combinations, then rule out degenerate cases: arrangements where the muscles, tendons, or bones would fail under the modeled loads. Now, with these final guesses, a couple of smart final eliminations are made.

1. Phylogenetic bracketing

Quick explanation: they look at modern relatives, like birds and crocodilians, to improve the aforementioned gander.

2. Optimality

With the physics simulations, one way to rank the best guesses is by the lowest metabolic cost: the least energy consumed to move. The reason being that evolution tends to favor efficiency. Someone who has to give their leg a shake before taking a step uses more energy than someone walking normally.

3. Bone scarring

This is also really neat. Muscles and tendons can leave marks where they attach to bone, allowing some insight into their anchor points to be gleaned.

4. Grouping

So anticlimactic, but you can’t just narrow it down to one. There are clouds of similar structures that exist as the best guesses for a dinosaur, usually reflected in a range of potential movement patterns.

Anyways, if this seems a little rushed, it is. I didn’t have the week to write it; I had the day. I’m glad to have gotten something out. Since I know this is the quintessential question for anyone who cares about dinosaurs even a little, here’s my favorite dinosaur: the Amargasaurus (https://visit.museum.wa.gov.au/boolabardip/amargasaurus-cazaui).

Amargasaurus cazaui. A plant-eating sauropod from Early Cretaceous Argentina, about 9 metres long, with those ridiculous paired neck spines. Photo: Jan Helebrant, CC0. More dinosaur (https://visit.museum.wa.gov.au/boolabardip/amargasaurus-cazaui).
https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/assets/amargasaurus.jpg

Devlog

This week’s experiment is a little dinosaur mechanics lab. Change the skull, ribcage, leg proportions, and ground softness, then see what happens to the model’s stride and load budget.

Gait Margin: https://abhikhur.com/blog/posts/the-maiden-voyage-and-some-dinosaurs/#devlog

The deeper Python version (https://github.com/abhikhur27/gait-margin) uses MuJoCo contact physics and segment geometry from a published Mussaurus dataset. It runs parameter sweeps and writes out trajectories and loads. Its torso has an idealized level guide, and its controller can fail. The assumptions and failed runs are documented in the repo.

Go make or do something cool folks. I’ll try to have a new book by next week.

-Abhi <3
