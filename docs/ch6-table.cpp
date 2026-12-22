// C++17 — g++ -std=c++17 -O2 -pthread ch6-table.cpp -o demo && ./demo
#include <algorithm>
#include <array>
#include <cassert>
#include <iostream>
#include <limits>
#include <map>
#include <mutex>
#include <shared_mutex>
#include <thread>
#include <vector>

class Table {
    struct Bucket {
        mutable std::shared_mutex m;
        std::map<unsigned, int> accounts;
    };
    std::array<Bucket, 8> buckets;
public:
    Table() {
        for (unsigned id : {1u, 2u, 9u})
            buckets[id % buckets.size()].accounts.emplace(id, 100000);
    }
    bool transfer(unsigned src, unsigned dst, int n) {
        if (src == dst || n <= 0) return false;
        auto a = src % buckets.size(), b = dst % buckets.size();
        std::unique_lock first(buckets[std::min(a,b)].m);
        std::unique_lock<std::shared_mutex> second;
        if (a != b) second = std::unique_lock(buckets[std::max(a,b)].m);
        auto& from = buckets[a].accounts;
        auto& to = buckets[b].accounts;
        auto x = from.find(src), y = to.find(dst);
        if (x == from.end() || y == to.end() || x->second < n ||
            y->second > std::numeric_limits<int>::max() - n) return false;
        x->second -= n;
        y->second += n;
        return true;
    }
    std::map<unsigned, int> snapshot() const {
        std::vector<std::shared_lock<std::shared_mutex>> guards;
        guards.reserve(buckets.size());
        for (auto const& b : buckets) guards.emplace_back(b.m);
        std::map<unsigned, int> result;
        for (auto const& b : buckets)
            result.insert(b.accounts.begin(), b.accounts.end());
        return result;
    }
};

int main() {
    Table t;
    bool same_bucket = t.transfer(1,9,3);
    assert(same_bucket);
    auto move = [&](unsigned from, unsigned to, int amount) {
        for (int i=0; i<10000; ++i) {
            bool ok = t.transfer(from,to,amount);
            assert(ok);
        }
    };
    std::thread a(move,1,2,2), b(move,2,1,1);
    for (int i=0; i<2000; ++i) {
        auto s = t.snapshot();
        assert(s.at(1)+s.at(2)+s.at(9) == 300000);
    }
    a.join();
    b.join();
    auto s = t.snapshot();
    assert(s.at(1)==89997 && s.at(2)==110000 && s.at(9)==100003);
    std::cout << s.at(1) << " + " << s.at(2) << " + " << s.at(9) << '\n';
}
